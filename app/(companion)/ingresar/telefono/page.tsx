"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { useAuth } from "../../../../src/auth/provider";
import { FormError, OnboardingScreen } from "../../../../src/companion/ui/Onboarding";
import { useAuthMessage } from "../../../../src/i18n/auth-message";
import { formatLocalPhone } from "../../../../src/lib/phone";
import { Input } from "../../../../src/ui/Input";
import { OtpGrid } from "../../../../src/ui/OtpGrid";

// SSO-first signup step 2 of N — mandatory phone capture.
//
// The user has just authenticated via Google/Apple/email-link. Firebase has
// a user record but Postgres does not yet — no auth_identity, no member.
// We drive Firebase linkWithPhoneNumber against the current user so the
// resulting ID token carries a verified phone_number claim. The subsequent
// POST /members in /ingresar/consentimiento then creates the user_profile
// with both providers (SSO + phone) and a populated phone_verified_at.
//
// We deliberately do NOT call POST /me/phone or POST /me/phone/confirm here
// — those endpoints assume an existing Deriva user_profile. For first-time
// signup, all provider claims ride in on the bearer for the /members call.

const OTP_LENGTH = 6;

type Stage =
  | { kind: "phone_input" }
  | { kind: "sending" }
  | { kind: "otp"; phone: string; error: string | null }
  | { kind: "confirming" };

export default function TelefonoCapturePage() {
  const t = useTranslations("signIn");
  const common = useTranslations("common");
  const authMessage = useAuthMessage();
  const router = useRouter();
  const { linkPhone, verifyLinkOtp } = useAuth();
  const [digits, setDigits] = useState("");
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [stage, setStage] = useState<Stage>({ kind: "phone_input" });
  const [phoneError, setPhoneError] = useState<string | null>(null);

  async function onSubmitPhone(event: FormEvent) {
    event.preventDefault();
    if (digits.length !== 8) return;
    const phone = `+569${digits}`;
    setStage({ kind: "sending" });
    setPhoneError(null);
    const result = await linkPhone(phone);
    if (!result.ok) {
      setStage({ kind: "phone_input" });
      setPhoneError(authMessage(result.code, "send_failed"));
      return;
    }
    setOtp(Array(OTP_LENGTH).fill(""));
    setStage({ kind: "otp", phone, error: null });
  }

  async function onSubmitOtp(event: FormEvent) {
    event.preventDefault();
    if (stage.kind !== "otp") return;
    const code = otp.join("");
    if (code.length !== OTP_LENGTH) return;
    setStage({ kind: "confirming" });
    const result = await verifyLinkOtp(code);
    if (!result.ok) {
      setStage({ ...stage, error: authMessage(result.code, "invalid_code") });
      return;
    }
    // Firebase token now carries verified phone_number. Continue to the
    // existing onboarding sequence; POST /members at the consent step will
    // bind phone+SSO to the new user_profile.
    router.push("/ingresar/preferencias");
  }

  const onOtpStage = stage.kind === "otp" || stage.kind === "confirming";

  if (!onOtpStage) {
    return (
      <OnboardingScreen
        step={t("step", { step: 2, total: 4 })}
        title={t("phone_title")}
        intro={t("phone_intro")}
      >
        <form onSubmit={onSubmitPhone} className="c-form">
          <Input
            label={common("phone_label")}
            mono
            prefix="+56 9"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="1234 5678"
            value={formatLocalPhone(digits)}
            error={Boolean(phoneError)}
            onChange={(event) => {
              setPhoneError(null);
              setDigits(event.target.value.replace(/\D/g, "").slice(0, 8));
            }}
          />
          {phoneError ? <FormError>{phoneError}</FormError> : null}
          <div className="c-actions">
            <button type="submit" className="c-btn" disabled={digits.length !== 8 || stage.kind === "sending"}>
              {common(stage.kind === "sending" ? "sending" : "send_code")}
            </button>
          </div>
        </form>
      </OnboardingScreen>
    );
  }

  const otpError = stage.kind === "otp" ? stage.error : null;
  const confirming = stage.kind === "confirming";
  return (
    <OnboardingScreen
      step={t("step", { step: 2, total: 4 })}
      title={common("code_title")}
      intro={common.rich("code_sent_to", { phone: () => <span className="c-num">+56 9 {formatLocalPhone(digits)}</span> })}
    >
      <form onSubmit={onSubmitOtp} className="c-form">
        <OtpGrid
          value={otp}
          onChange={(next) => {
            setOtp(next);
            if (stage.kind === "otp" && stage.error) setStage({ ...stage, error: null });
          }}
          length={OTP_LENGTH}
          error={Boolean(otpError)}
          disabled={confirming}
          ariaLabel={common("code_group_sms", { count: OTP_LENGTH })}
          describedById={otpError ? "otp-error" : undefined}
        />
        {otpError ? <FormError id="otp-error">{otpError}</FormError> : null}
        <button
          type="button"
          className="c-link"
          style={{ alignSelf: "flex-start" }}
          onClick={() => {
            setStage({ kind: "phone_input" });
            setOtp(Array(OTP_LENGTH).fill(""));
          }}
        >
          {t("phone_change")}
        </button>
        <div className="c-actions">
          <button type="submit" className="c-btn" disabled={otp.join("").length !== OTP_LENGTH || confirming}>
            {common(confirming ? "confirming" : "confirm")}
          </button>
        </div>
      </form>
    </OnboardingScreen>
  );
}
