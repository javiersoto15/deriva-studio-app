"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiClient, type MemberSelfProfile } from "../../../../src/api/hooks";
import { useAuth } from "../../../../src/auth/provider";
import { FormError, OnboardingScreen } from "../../../../src/companion/ui/Onboarding";
import { useAuthMessage } from "../../../../src/i18n/auth-message";
import { OtpGrid } from "../../../../src/ui/OtpGrid";

// After OTP verify, ask the backend whether this Firebase identity already has
// a member profile. Firebase verifies identity only; the Deriva-owned mapping
// lives in Postgres (`auth_identities` → `user_profiles` → `member_id`).
// /me resolves this transparently — we never see the firebase_uid client-side
// (only the bearer token), and a 200 from /me means the auth_identity already
// links to an existing member, so we skip onboarding and route to /carta.
//
// Resolves to:
//   { kind: "exists", profile } → backend returned a member profile → route to /carta
//   { kind: "new" }              → backend returned 404 → route to /ingresar/preferencias
//   { kind: "timeout" }          → /me didn't answer in time → treat as "new"
//
// The 1500ms cap is deliberately tight: returning users on a warm connection
// will be sub-300ms; anything slower and we'd rather show preferences (the
// backend ignores the body on replay) than freeze on the verify screen.
type ProbeResult =
  | { kind: "exists"; profile: MemberSelfProfile }
  | { kind: "new" }
  | { kind: "timeout" };

async function probeExistingMember(): Promise<ProbeResult> {
  const probe = apiClient.GET("/me").then<ProbeResult>(({ data }) => {
    if (data) return { kind: "exists", profile: data };
    // 404 means new; 401/403/5xx also fall through to "new" so we don't trap the user on
    // verify. The onboarding handler's replay-as-200 path will recover.
    return { kind: "new" };
  });
  const timeout = new Promise<ProbeResult>((resolve) =>
    setTimeout(() => resolve({ kind: "timeout" }), 1500)
  );
  return Promise.race([probe, timeout]);
}

const LENGTH = 6;

export default function VerifyOtpPage() {
  const t = useTranslations("signIn");
  const common = useTranslations("common");
  const authMessage = useAuthMessage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { verifyOtp } = useAuth();
  const [digits, setDigits] = useState<string[]>(Array(LENGTH).fill(""));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const code = digits.join("");
  const ready = code.length === LENGTH;

  function onOtpChange(next: string[]) {
    if (error) setError(null);
    setDigits(next);
  }

  async function onConfirm() {
    setSubmitting(true);
    setError(null);
    const result = await verifyOtp(code);
    if (!result.ok) {
      setSubmitting(false);
      // No silent navigation — surface failure inline beneath the code grid.
      setError(authMessage(result.code, "invalid_code"));
      return;
    }
    // Phone re-registration branch: if this Firebase identity already maps
    // to a member, skip onboarding and seed the cache so /carta paints with
    // the real profile on first frame.
    const probe = await probeExistingMember();
    setSubmitting(false);
    if (probe.kind === "exists") {
      queryClient.setQueryData(["me"], probe.profile);
      router.push("/carta");
      return;
    }
    // New phone-first user. Send through the optional email-capture step
    // first; the user can skip and continue to preferences either way.
    router.push("/ingresar/email");
  }

  return (
    <OnboardingScreen
      backHref="/ingresar"
      step={t("step", { step: 2, total: 4 })}
      title={common("code_title")}
      intro={t("code_intro")}
    >
      <form
        className="c-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && !submitting) void onConfirm();
        }}
      >
        <OtpGrid
          value={digits}
          onChange={onOtpChange}
          length={LENGTH}
          error={Boolean(error)}
          disabled={submitting}
          ariaLabel={common("code_group_sms", { count: LENGTH })}
          describedById={error ? "otp-error" : undefined}
        />
        {error ? <FormError id="otp-error">{error}</FormError> : null}
        <Link href="/ingresar" className="c-link" style={{ alignSelf: "flex-start" }}>{t("code_resend")}</Link>
        <div className="c-actions">
          <button type="submit" className="c-btn" disabled={!ready || submitting}>
            {submitting ? t("code_verifying") : common("confirm")}
          </button>
        </div>
      </form>
    </OnboardingScreen>
  );
}
