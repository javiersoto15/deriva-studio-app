"use client";

import { companionFetch } from "../../../../src/api/companion-fetch";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Member } from "../../../../src/api/hooks";
import { RedeemCampaignTokenError, useAddEmail, useRedeemCampaignToken } from "../../../../src/api/hooks";
import { setEmailVerificationReturn } from "../../../../src/lib/emailVerificationReturn";
import { useAuth } from "../../../../src/auth/provider";
import { FormError, OnboardingScreen } from "../../../../src/companion/ui/Onboarding";
import type { MemberWithFirstName } from "../../../../src/lib/member";
import { clearDraft, readDraft } from "../../../../src/lib/onboardingDraft";
import { submitMemberAccount } from "../../../../src/lib/member-submission";
import { ToggleRow } from "../../../../src/ui/Toggle";

const STORAGE_KEY = "derivaCampaignToken";

function readToken(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function clearToken(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export default function ConsentPage() {
  const router = useRouter();
  const t = useTranslations("signup");
  const queryClient = useQueryClient();
  const { getIdToken } = useAuth();
  const redeemCampaignToken = useRedeemCampaignToken();
  const addEmail = useAddEmail();
  const [marketing, setMarketing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function attemptRedeem(token: string, attempt = 0): Promise<void> {
    try {
      const result = await redeemCampaignToken.mutateAsync({ token });
      // §3.5 success — seed the cached Member with the reconciled email +
      // first_name so /carta can greet the customer by name without waiting
      // for the next /me roundtrip.
      clearToken();
      queryClient.setQueryData<MemberWithFirstName | undefined>(["me"], (prev) => {
        const base: Partial<Member> = prev ?? {};
        return {
          ...(base as Member),
          email: result.email,
          first_name: result.first_name
        } as MemberWithFirstName;
      });
    } catch (err) {
      if (err instanceof RedeemCampaignTokenError) {
        // Terminal errors — clear and proceed silently. No error UI per spec.
        if (err.status === 410 || err.status === 404 || err.status === 409) {
          if (err.status === 409) {
            // eslint-disable-next-line no-console
            console.warn("[redeem-campaign-token] email conflict (409); proceeding without reconciliation");
          }
          clearToken();
          return;
        }
      }
      // Network / 5xx — retry once with exponential backoff, then give up.
      if (attempt < 1) {
        await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt)));
        return attemptRedeem(token, attempt + 1);
      }
      clearToken();
    }
  }

  async function createAccount() {
    setSubmitting(true);
    setError(null);
    const outcome = await submitMemberAccount(async () => {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
      const idToken = await getIdToken();
      if (!idToken) {
        throw new Error("missing Firebase ID token");
      }
      const now = new Date().toISOString();
      // Pull the full onboarding draft (name + preferences captured on step 3)
      // and send everything in one envelope. Backend's Onboarding flow honors
      // profile.Name when set and persists profile.Preferences via insertMemberTx.
      const draft = readDraft();
      const res = await companionFetch(`${base}/members`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${idToken}`
        },
        body: JSON.stringify({
          name: draft.name || undefined,
          // Optional captured email — backend persists with
          // email_verified_at=null. We trigger the verification action link
          // separately after the member row exists (see post-creation block
          // below). The phone is already on the Firebase bearer (with a
          // verified phone_number claim), so the backend reads it from
          // there — no need to include it in this body.
          email: draft.email || undefined,
          preferences: {
            favorite_drink: draft.favorite_drink,
            milk: draft.milk,
            dietary_notes: draft.note
          },
          notification_prefs: {
            transactional: true,
            marketing
          },
          consent_timestamps: {
            terms_accepted_at: now,
            marketing_at: marketing ? now : undefined,
            transactional_at: now
          }
        })
      });
      if (!res.ok) {
        throw new Error(`POST /members failed: ${res.status}`);
      }
      // Capture the email before clearing the draft so we can kick off the
      // verification action link after the member row exists.
      const capturedEmail = draft.email?.trim();
      // Prime the /me cache from the response so /carta renders the new
      // identity without waiting for a refetch.
      try {
        const created = (await res.json()) as Member;
        queryClient.setQueryData(["me"], created);
      } catch {
        // body parse failure is non-fatal; React Query will refetch
      }

      // §3.5 — if the user arrived from an Apertura deep-link, redeem the
      // campaign token now that a Firebase-backed member exists.
      const token = readToken();
      if (token) {
        await attemptRedeem(token);
      }

      // If the user supplied an email during onboarding, queue the
      // Firebase action-link verification now that user_profile + member
      // exist. Failures here are non-fatal — the user can resend from
      // /estudio. We swallow conflicts (email_taken would be very rare
      // here since /members just accepted it) to avoid blocking the
      // splash transition.
      if (capturedEmail) {
        try {
          setEmailVerificationReturn("/carta");
          await addEmail.mutateAsync({ email: capturedEmail });
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn("[Deriva] email verification queue failed", err);
        }
      }
    }, clearDraft, () => router.push("/carta"));

    if (!outcome.ok) {
      console.error("[Deriva] consentimiento submit", outcome.error);
      setError(t("member_create_failed"));
    }
    setSubmitting(false);
  }

  return (
    <OnboardingScreen
      backHref="/ingresar/preferencias"
      step="Paso 4 de 4"
      title="Antes de empezar"
      intro="Tú decides qué recibir. Los avisos sobre tu cuenta y tus puntos llegan siempre."
    >
      <div style={{ display: "flex", flexDirection: "column", paddingTop: 20 }}>
        <ToggleRow
          label="Rondas y eventos"
          description="Cuéntenme de nuevas rondas y eventos."
          checked={marketing}
          onChange={setMarketing}
        />
        <ToggleRow
          label="Datos anónimos"
          description="Ayudar a mejorar la app con datos anónimos."
          checked={analytics}
          onChange={setAnalytics}
        />
      </div>
      <div className="c-actions">
        {error ? <FormError>{error}</FormError> : null}
        <button type="button" className="c-btn" onClick={createAccount} disabled={submitting}>
          {submitting ? "Creando tu cuenta…" : "Crear cuenta"}
        </button>
        <p className="c-soft c-small">
          Al crear tu cuenta aceptas los{" "}
          <a href="https://derivastudio.cl/privacidad" className="c-inline-link">términos y la política de privacidad</a>.
          Responsable de datos: Nucleo Studio Group SpA.
        </p>
      </div>
    </OnboardingScreen>
  );
}
