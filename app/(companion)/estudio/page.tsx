"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  apiClient,
  parseIdentityConflict,
  useIdentity,
  useLinkProvider,
  useMemberProfile,
  useUnlinkProvider,
  type LinkedProvider
} from "../../../src/api/hooks";
import { useAuth } from "../../../src/auth/provider";
import type { SsoProvider } from "../../../src/auth/provider";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { FormError } from "../../../src/companion/ui/Onboarding";
import { EmailAddSheet } from "../../../src/ui/EmailAddSheet";
import { Input } from "../../../src/ui/Input";
import { PhoneAddSheet } from "../../../src/ui/PhoneAddSheet";
import { AccountDeletion } from "./_components/AccountDeletion";

// Provider → human label + brand mark. Keep in sync with the LinkedProvider
// enum in openapi.yaml. We intentionally do not display the raw firebase_uid;
// `subject` is the user-visible credential (normalized phone, email, or
// provider sub) sourced from auth_identities, not from Firebase.
const PROVIDER_LABELS: Record<LinkedProvider["provider"], string> = {
  phone: "Teléfono",
  "email-link": "Email",
  password: "Contraseña",
  "google.com": "Google",
  "apple.com": "Apple"
};

function maskEmail(value: string): string {
  const [head, tail] = value.split("@");
  return head && tail ? `${head.slice(0, 4)}···@${tail}` : value;
}

function maskPhone(value: string): string {
  return value.replace(/^\+569\d{4}(\d{4})$/, "+56 9 ···· $1").replace(/(\+56 9) ?\d{2}(\d{2}) ?(\d{4})/, "$1 ·· $2$3");
}

function shortenUserId(value: string): string {
  return value.length <= 12 ? value : `${value.slice(0, 7)}…${value.slice(-4)}`;
}

const memberSince = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", month: "long", year: "numeric" });

function formatSince(value: string | undefined): string | null {
  if (!value) return null;
  // A bare date would otherwise be read as UTC midnight, the day before in Santiago.
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value);
  return Number.isNaN(date.getTime()) ? null : memberSince.format(date);
}

function Row({ title, detail, action }: { title: ReactNode; detail?: ReactNode; action?: ReactNode }) {
  return (
    <li className="c-row">
      <div>
        <strong>{title}</strong>
        {detail ? <span className="c-soft c-small">{detail}</span> : null}
      </div>
      {action}
    </li>
  );
}

export default function EstudioPage() {
  const profileQuery = useMemberProfile();
  const profile = profileQuery.data;
  const { data: identity } = useIdentity();
  const { signOut } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [nameFailed, setNameFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const signOutTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (signOutTimeout.current) clearTimeout(signOutTimeout.current);
    };
  }, []);

  function startEditName() {
    setNameDraft(profile?.display_name ?? "");
    setNameFailed(false);
    setEditing(true);
  }

  async function saveName() {
    const next = nameDraft.trim();
    if (!next || next === profile?.display_name) {
      setEditing(false);
      return;
    }
    setSavingName(true);
    setNameFailed(false);
    try {
      const { error } = await apiClient.PATCH("/me", { body: { name: next } });
      if (error) throw error;
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "profile"] });
      setEditing(false);
    } catch (err) {
      console.error("[Deriva] estudio name save", err);
      setNameFailed(true);
    } finally {
      setSavingName(false);
    }
  }

  const emailVerified = Boolean(profile?.email_verified_at);
  const phoneVerified = Boolean(profile?.phone_verified_at);
  const linkedProviders = identity?.linked_providers ?? [];
  const onlyMethod = linkedProviders.length <= 1;
  const [openSheet, setOpenSheet] = useState<"email" | "phone" | null>(null);
  const auth = useAuth();
  const linkProviderMutation = useLinkProvider();
  const unlinkProviderMutation = useUnlinkProvider();
  const [methodBusy, setMethodBusy] = useState<LinkedProvider["provider"] | null>(null);
  const [methodError, setMethodError] = useState<string | null>(null);

  // SSO providers the user can connect from this surface. Phone/email are
  // added via their dedicated sheets; password is intentionally absent.
  const SSO_OPTIONS: SsoProvider[] = ["google.com"];
  const connectedProviders = new Set(linkedProviders.map((p) => p.provider));
  const ssoAvailable = SSO_OPTIONS.filter((p) => !connectedProviders.has(p));

  async function onConnectSso(provider: SsoProvider) {
    setMethodBusy(provider);
    setMethodError(null);
    try {
      const linkResult = await auth.linkProvider(provider);
      if (!linkResult.ok) {
        // Firebase popup failure (cancelled, blocked, etc.). No backend
        // mutation attempted yet.
        if (linkResult.code !== "auth/popup-closed-by-user" && linkResult.code !== "auth/cancelled-popup-request") {
          setMethodError(linkResult.message);
        }
        return;
      }
      // Firebase link succeeded; mirror it server-side.
      try {
        await linkProviderMutation.mutateAsync(linkResult.credential);
      } catch (err) {
        const conflict = parseIdentityConflict(err);
        if (conflict?.code === "provider_taken") {
          // Backend rejected — undo Firebase link to keep state consistent.
          await auth.unlinkFirebaseProvider(provider);
          setMethodError(conflict.message);
          return;
        }
        setMethodError("No pudimos guardar la conexión. Inténtalo otra vez.");
      }
    } finally {
      setMethodBusy(null);
    }
  }

  async function onDisconnect(provider: LinkedProvider["provider"]) {
    if (onlyMethod) {
      setMethodError("Este es tu único método de ingreso. Suma otro y vuelve.");
      return;
    }
    setMethodBusy(provider);
    setMethodError(null);
    try {
      try {
        await unlinkProviderMutation.mutateAsync(provider);
      } catch (err) {
        const conflict = parseIdentityConflict(err);
        if (conflict?.code === "last_method_cant_remove") {
          setMethodError(conflict.message);
          return;
        }
        setMethodError("No pudimos desconectar. Inténtalo otra vez.");
        return;
      }
      // Backend cleared; clean up Firebase. Failure here is non-fatal —
      // the backend is the source of truth for auth_identities; a stale
      // Firebase provider will be reconciled on next sign-in.
      if (provider === "google.com" || provider === "apple.com" || provider === "phone" || provider === "password") {
        await auth.unlinkFirebaseProvider(provider);
      }
    } finally {
      setMethodBusy(null);
    }
  }

  async function onSignOut() {
    if (!confirmingSignOut) {
      setConfirmingSignOut(true);
      if (signOutTimeout.current) clearTimeout(signOutTimeout.current);
      signOutTimeout.current = setTimeout(() => {
        setConfirmingSignOut(false);
        signOutTimeout.current = null;
      }, 4000);
      return;
    }
    if (signOutTimeout.current) {
      clearTimeout(signOutTimeout.current);
      signOutTimeout.current = null;
    }
    try {
      await signOut();
    } catch (error) {
      console.error("[Deriva] sign out", error);
    }
    router.push("/inicio");
  }

  const since = formatSince(profile?.member_since);
  const remembered = [
    { label: "Ritual", value: profile?.ritual },
    { label: "Bebida favorita", value: profile?.favorite_drink },
    { label: "Cumpleaños", value: profile?.birthday }
  ].filter((fact) => fact.value && fact.value !== "—");

  return (
    <div className="c-ground">
      <main id="panel-estudio" role="tabpanel" aria-labelledby="tab-estudio" className="c-screen c-screen--tabs">
        {!profile ? (
          profileQuery.isError || profileQuery.isPaused ? (
            <>
              <h1 className="c-h1">Cuenta</h1>
              <LoadProblem paused={profileQuery.isPaused} onRetry={() => void profileQuery.refetch()} />
            </>
          ) : (
            <div className="c-late" aria-busy="true">
              <p className="sr-only" role="status">Cargando tu cuenta</p>
              <span className="c-skel" style={{ width: "60%", height: 34 }} />
              <span className="c-skel" style={{ width: "40%", height: 18, marginTop: 12 }} />
              {[0, 1, 2].map((row) => <span key={row} className="c-skel" style={{ height: 48, marginTop: 18 }} />)}
            </div>
          )
        ) : (
          <>
            {editing ? (
              <form
                className="c-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveName();
                }}
              >
                <h1 className="c-h1">Cuenta</h1>
                <Input
                  label="Tu nombre"
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  autoComplete="given-name"
                  autoFocus
                />
                {nameFailed ? <FormError>No pudimos guardar tu nombre. Inténtalo otra vez.</FormError> : null}
                <div className="c-pair">
                  <button type="submit" className="c-btn" disabled={savingName || nameDraft.trim().length === 0}>
                    {savingName ? "Guardando…" : "Guardar"}
                  </button>
                  <button type="button" className="c-btn c-btn--outline" onClick={() => setEditing(false)}>Cancelar</button>
                </div>
              </form>
            ) : (
              <header>
                <div className="c-head">
                  <h1 className="c-h1">{profile.display_name || "Tu cuenta"}</h1>
                  <button type="button" className="c-link" aria-label="Editar nombre" onClick={startEditName}>Editar</button>
                </div>
                {since ? <p className="c-soft" style={{ paddingTop: 4 }}>En Deriva desde {since}</p> : null}
              </header>
            )}

            <section className="c-section" aria-labelledby="contacts-title">
              <h2 id="contacts-title" className="c-h2">Contacto</h2>
              <ul className="c-list">
                <Row
                  title="Teléfono"
                  detail={profile.phone ? `${maskPhone(profile.phone)} · ${phoneVerified ? "Confirmado" : "Sin confirmar"}` : "Sin teléfono"}
                  action={
                    <button type="button" className="c-link" aria-label={profile.phone ? "Cambiar teléfono" : "Sumar teléfono"} onClick={() => setOpenSheet("phone")}>
                      {profile.phone ? "Cambiar" : "Sumar"}
                    </button>
                  }
                />
                <Row
                  title="Email"
                  detail={profile.email ? `${maskEmail(profile.email)} · ${emailVerified ? "Confirmado" : "Sin confirmar"}` : "Sin email"}
                  action={
                    <button type="button" className="c-link" aria-label={profile.email ? "Cambiar email" : "Sumar email"} onClick={() => setOpenSheet("email")}>
                      {profile.email ? "Cambiar" : "Sumar"}
                    </button>
                  }
                />
              </ul>
            </section>

            <section className="c-section" aria-labelledby="methods-title">
              <h2 id="methods-title" className="c-h2">Cómo ingresas</h2>
              <ul className="c-list">
                {linkedProviders.map((provider) => (
                  <Row
                    key={`${provider.provider}:${provider.subject}`}
                    title={PROVIDER_LABELS[provider.provider]}
                    detail={provider.provider === "phone" ? maskPhone(provider.subject) : provider.subject.includes("@") ? maskEmail(provider.subject) : "Conectado"}
                    action={
                      onlyMethod ? (
                        <span className="c-soft c-small">Único método</span>
                      ) : (
                        <button
                          type="button"
                          className="c-link"
                          aria-label={`Desconectar ${PROVIDER_LABELS[provider.provider]}`}
                          disabled={methodBusy !== null}
                          onClick={() => void onDisconnect(provider.provider)}
                        >
                          {methodBusy === provider.provider ? "Quitando…" : "Desconectar"}
                        </button>
                      )
                    }
                  />
                ))}
                {ssoAvailable.map((provider) => (
                  <Row
                    key={`add:${provider}`}
                    title={PROVIDER_LABELS[provider]}
                    detail="Sin conectar"
                    action={
                      <button
                        type="button"
                        className="c-link"
                        aria-label={`Conectar ${PROVIDER_LABELS[provider]}`}
                        disabled={methodBusy !== null}
                        onClick={() => void onConnectSso(provider)}
                      >
                        {methodBusy === provider ? "Conectando…" : "Conectar"}
                      </button>
                    }
                  />
                ))}
                {/* Same wording as /ingresar until Apple sign-in is available. */}
                {connectedProviders.has("apple.com") ? null : <Row title="Apple" detail="Próximamente" />}
              </ul>
              {methodError ? <div style={{ paddingTop: 12 }}><FormError>{methodError}</FormError></div> : null}
            </section>

            {remembered.length > 0 ? (
              <section className="c-section" aria-labelledby="remembered-title">
                <h2 id="remembered-title" className="c-h2">Lo que recordamos de ti</h2>
                <dl className="c-facts">
                  {remembered.map((fact) => (
                    <div key={fact.label}><dt className="c-soft">{fact.label}</dt><dd style={{ flex: "0 1 auto" }}>{fact.value}</dd></div>
                  ))}
                </dl>
              </section>
            ) : null}

            <section className="c-section" aria-labelledby="more-title">
              <h2 id="more-title" className="c-h2">Ayuda y privacidad</h2>
              <ul className="c-list">
                <Row
                  title="Datos y privacidad"
                  action={<a href="https://derivastudio.cl/privacidad" className="c-link">Ver política</a>}
                />
                {/* The Deriva-owned us_ id, for support only. The Firebase UID is never shown. */}
                {identity?.user_id ? (
                  <Row
                    title="Código de soporte"
                    detail={<span className="c-num">{shortenUserId(identity.user_id)}</span>}
                    action={
                      <button
                        type="button"
                        className="c-link"
                        onClick={async () => {
                          await navigator.clipboard?.writeText(identity.user_id);
                          setCopied(true);
                        }}
                      >
                        <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
                      </button>
                    }
                  />
                ) : null}
                <AccountDeletion />
              </ul>
            </section>

            <div className="c-actions">
              <button type="button" className="c-btn c-btn--outline" onClick={onSignOut}>
                <span aria-live="polite">{confirmingSignOut ? "Toca otra vez para cerrar sesión" : "Cerrar sesión"}</span>
              </button>
            </div>
          </>
        )}
      </main>
      <EmailAddSheet open={openSheet === "email"} onClose={() => setOpenSheet(null)} initialEmail={profile?.email} />
      <PhoneAddSheet open={openSheet === "phone"} onClose={() => setOpenSheet(null)} initialPhone={profile?.phone} />
    </div>
  );
}
