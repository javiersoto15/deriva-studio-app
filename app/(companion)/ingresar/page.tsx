"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FestiveStackedLogo } from "../../../src/ui/FestiveStackedLogo";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type FormEvent } from "react";
import { apiClient, type MemberSelfProfile } from "../../../src/api/hooks";
import { appleAvailable } from "../../../src/auth/apple";
import { useAuth } from "../../../src/auth/provider";
import { FormError } from "../../../src/companion/ui/Onboarding";
import { Paper, Room } from "../../../src/companion/ui/Planes";
import { signInCancelled, useAuthMessage } from "../../../src/i18n/auth-message";
import { formatLocalPhone } from "../../../src/lib/phone";
import { Input } from "../../../src/ui/Input";

// §3.5 — campaign-token deep-link reader. Persists ?ct=<token> from the
// Apertura email into sessionStorage so the consent step can call
// /me/redeem-campaign-token after signup. Renders nothing.
function CampaignTokenCapture() {
  const params = useSearchParams();
  useEffect(() => {
    const token = params.get("ct");
    if (!token) return;
    try {
      sessionStorage.setItem("derivaCampaignToken", token);
    } catch {
      // Storage unavailable (private mode, etc.) — silently no-op.
    }
  }, [params]);
  return null;
}

// After a fresh Firebase identity is established, probe /me to learn whether
// it already maps to a Deriva user_profile. Returning users skip onboarding;
// new SSO users still need to capture a phone (Deriva loyalty is phone-bound
// at the counter).
type ProbeResult =
  | { kind: "exists"; profile: MemberSelfProfile }
  | { kind: "new" };

async function probeMember(): Promise<ProbeResult> {
  const probe = apiClient.GET("/me").then<ProbeResult>(({ data }) => {
    if (data) return { kind: "exists", profile: data };
    return { kind: "new" };
  });
  const timeout = new Promise<ProbeResult>((resolve) =>
    setTimeout(() => resolve({ kind: "new" }), 1500)
  );
  return Promise.race([probe, timeout]);
}

export default function IngresarPage() {
  const t = useTranslations("signIn");
  const common = useTranslations("common");
  const authMessage = useAuthMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { signInWithPhone, signInWithGoogle, signInWithApple } = useAuth();
  const [digits, setDigits] = useState("");
  const [submitting, setSubmitting] = useState<"phone" | "google.com" | "apple.com" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onPhoneSubmit(event: FormEvent) {
    event.preventDefault();
    if (digits.length < 8) return;
    setSubmitting("phone");
    setError(null);
    const result = await signInWithPhone(`+569${digits}`);
    setSubmitting(null);
    if (!result.ok) {
      setError(authMessage(result.code, "send_failed"));
      return;
    }
    router.push("/ingresar/verificar");
  }

  async function onSso(provider: "google.com" | "apple.com") {
    setSubmitting(provider);
    setError(null);
    const result =
      provider === "google.com" ? await signInWithGoogle() : await signInWithApple();
    if (!result.ok) {
      setSubmitting(null);
      if (!signInCancelled(result)) setError(authMessage(result.code));
      return;
    }
    const probe = await probeMember();
    setSubmitting(null);
    if (probe.kind === "exists") {
      queryClient.setQueryData(["me"], probe.profile);
      router.push("/carta");
      return;
    }
    // New SSO identity — Deriva needs a phone before the loyalty surfaces are
    // useful at the counter.
    router.push("/ingresar/telefono");
  }

  const phoneReady = digits.length === 8;
  const busy = submitting !== null;
  const apple = appleAvailable();

  return (
    <div className="c-ground">
      <main className="c-screen">
        <Suspense fallback={null}>
          <CampaignTokenCapture />
        </Suspense>
        <Room photo="bar" nav={<span className="c-logo"><FestiveStackedLogo height={72} onDark /></span>}>
          <h1 className="c-h1">{t("title")}</h1>
        </Room>
        <Paper>
        <p className="c-soft">
          {t("intro")}
        </p>

        <form onSubmit={onPhoneSubmit} className="c-form" style={{ paddingTop: 20 }}>
          <Input
            label={common("phone_label")}
            mono
            prefix="+56 9"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="1234 5678"
            value={formatLocalPhone(digits)}
            onChange={(event) => {
              setError(null);
              setDigits(event.target.value.replace(/\D/g, "").slice(0, 8));
            }}
          />
          {error ? <FormError>{error}</FormError> : null}
          <button type="submit" className="c-btn" disabled={!phoneReady || busy}>
            {common(submitting === "phone" ? "sending" : "send_code")}
          </button>
        </form>

        <div className="c-form" style={{ paddingTop: 28, gap: 10 }}>
          <p className="c-soft c-small">{t("or_account")}</p>
          <button type="button" className="c-btn c-btn--outline" disabled={busy} onClick={() => onSso("google.com")}>
            <GoogleMark />
            <span>{submitting === "google.com" ? t("connecting") : t("continue_with", { provider: "Google" })}</span>
          </button>
          <button type="button" className="c-btn c-btn--outline" disabled={busy || !apple} onClick={() => onSso("apple.com")}>
            <AppleMark />
            <span>{!apple ? t("apple_soon") : submitting === "apple.com" ? t("connecting") : t("continue_with", { provider: "Apple" })}</span>
          </button>
        </div>

        <div className="c-actions c-small c-soft">
          <p>{t("opening_email")}</p>
          <p>
            {t.rich("terms_continue", {
              link: (chunks) => <a href="https://derivastudio.cl/privacidad" className="c-inline-link">{chunks}</a>
            })}
          </p>
        </div>
        </Paper>
      </main>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <path
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84c-.21 1.12-.84 2.07-1.79 2.71v2.26h2.9c1.7-1.56 2.69-3.87 2.69-6.61z"
        fill="#4285F4"
      />
      <path
        d="M9 18c2.43 0 4.47-.81 5.96-2.18l-2.9-2.26c-.81.54-1.83.86-3.06.86-2.35 0-4.34-1.59-5.05-3.72H.96v2.34A8.997 8.997 0 0 0 9 18z"
        fill="#34A853"
      />
      <path
        d="M3.95 10.71A5.41 5.41 0 0 1 3.66 9c0-.59.1-1.17.29-1.71V4.95H.96A8.996 8.996 0 0 0 0 9c0 1.45.35 2.82.96 4.05l2.99-2.34z"
        fill="#FBBC05"
      />
      <path
        d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A8.997 8.997 0 0 0 .96 4.95l2.99 2.34C4.66 5.17 6.65 3.58 9 3.58z"
        fill="#EA4335"
      />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg width="16" height="20" viewBox="0 0 16 20" fill="currentColor" aria-hidden>
      <path d="M13.07 10.62c-.02-2.35 1.92-3.48 2.01-3.54-1.1-1.6-2.81-1.82-3.41-1.85-1.45-.15-2.84.85-3.58.85-.75 0-1.89-.83-3.11-.81-1.6.02-3.07.93-3.9 2.36-1.66 2.88-.42 7.13 1.2 9.46.79 1.13 1.73 2.41 2.96 2.36 1.19-.05 1.63-.77 3.07-.77 1.44 0 1.84.77 3.1.74 1.28-.02 2.09-1.16 2.87-2.29.9-1.32 1.27-2.6 1.29-2.67-.03-.01-2.48-.95-2.5-3.84zM10.7 3.71c.65-.79 1.09-1.89.97-2.98-.94.04-2.07.62-2.74 1.41-.6.7-1.13 1.82-.99 2.89 1.04.08 2.11-.53 2.76-1.32z" />
    </svg>
  );
}
