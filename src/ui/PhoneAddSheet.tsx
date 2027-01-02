"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import {
  parseIdentityConflict,
  useAddPhone,
  useConfirmPhone,
  type IdentityConflict,
  type LinkedProvider
} from "../api/hooks";
import { useAuth } from "../auth/provider";
import { useAuthMessage } from "../i18n/auth-message";
import { formatLocalPhone } from "../lib/phone";
import { Input } from "./Input";
import { OtpGrid } from "./OtpGrid";
import { Sheet } from "./Sheet";

// Add or change the member's phone. The new contract is two-step:
//
//   1. POST /me/phone        — preflight uniqueness; backend returns
//                              202 { ready: true } or 409 IdentityConflict.
//   2. Firebase linkPhone     — frontend drives Firebase phone OTP against
//                              the *current* (already-authed) user via
//                              linkWithPhoneNumber, so the user's primary
//                              session is preserved.
//   3. verifyLinkOtp          — confirms the code AND force-refreshes the
//                              Firebase ID token so the next request carries
//                              the new verified phone_number claim.
//   4. POST /me/phone/confirm — backend reads phone_number off the bearer
//                              token, binds the phone to user_profiles,
//                              sets phone_verified_at, returns LinkedProvider.
//
// 403 on confirm = token lacks verified phone_number (shouldn't happen since
// verifyLinkOtp forced a refresh, but we treat it as a retry-able error).
// 409 on either backend call = IdentityConflict (phone_taken / provider_taken
// / last_method_cant_remove) — surfaced inline via parseIdentityConflict.

export type PhoneAddSheetProps = {
  open: boolean;
  onClose: () => void;
  initialPhone?: string;
};

type SheetState =
  | { kind: "idle" }
  | { kind: "preflighting" }
  | { kind: "otp_input"; phone: string; error: string | null }
  | { kind: "confirming"; phone: string }
  | { kind: "linked"; provider: LinkedProvider }
  | { kind: "conflict"; body: IdentityConflict; phone: string }
  | { kind: "firebase_error"; phone: string; message: string };

function normalizeToE164(digits: string): string {
  const trimmed = digits.replace(/\D/g, "").slice(0, 8);
  return `+569${trimmed}`;
}

function formatPhonePretty(e164: string): string {
  // +569XXXXXXXX → "+56 9 XXXX XXXX"
  const m = /^\+569(\d{4})(\d{4})$/.exec(e164);
  if (!m) return e164;
  return `+56 9 ${m[1]} ${m[2]}`;
}

const OTP_LENGTH = 6;

export function PhoneAddSheet({ open, onClose, initialPhone }: PhoneAddSheetProps) {
  const t = useTranslations("contactSheets");
  const common = useTranslations("common");
  const conflictCopy = useTranslations("conflicts");
  const authMessage = useAuthMessage();
  const auth = useAuth();
  const addPhone = useAddPhone();
  const confirmPhone = useConfirmPhone();
  const seed = (initialPhone ?? "").replace(/^\+?56\s?9?\s?/, "").replace(/\D/g, "").slice(0, 8);
  const [digits, setDigits] = useState(seed);
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [state, setState] = useState<SheetState>({ kind: "idle" });

  useEffect(() => {
    if (open) {
      setDigits(seed);
      setOtp(Array(OTP_LENGTH).fill(""));
      setState({ kind: "idle" });
    }
  }, [open, seed]);

  // Step 1 + 2: preflight → start Firebase OTP.
  async function onSubmitPhone(e: FormEvent) {
    e.preventDefault();
    if (digits.length < 8) return;
    const phone = normalizeToE164(digits);
    setState({ kind: "preflighting" });
    try {
      await addPhone.mutateAsync({ phone });
    } catch (err) {
      const conflict = parseIdentityConflict(err);
      if (conflict) {
        setState({ kind: "conflict", body: conflict, phone });
        return;
      }
      setState({ kind: "firebase_error", phone, message: t("phone_check_failed") });
      return;
    }
    // Preflight OK → drive Firebase phone link on the current user.
    const result = await auth.linkPhone(phone);
    if (!result.ok) {
      setState({ kind: "firebase_error", phone, message: authMessage(result.code) });
      return;
    }
    setOtp(Array(OTP_LENGTH).fill(""));
    setState({ kind: "otp_input", phone, error: null });
  }

  // Step 3 + 4: verify OTP + force-refresh token + call backend confirm.
  async function onSubmitOtp(e: FormEvent) {
    e.preventDefault();
    if (state.kind !== "otp_input") return;
    const code = otp.join("");
    if (code.length !== OTP_LENGTH) return;
    const verifyResult = await auth.verifyLinkOtp(code);
    if (!verifyResult.ok) {
      setState({ ...state, error: authMessage(verifyResult.code) });
      return;
    }
    setState({ kind: "confirming", phone: state.phone });
    try {
      const provider = await confirmPhone.mutateAsync();
      // provider is LinkedProvider with verified_at set.
      setState({ kind: "linked", provider });
    } catch (err) {
      const conflict = parseIdentityConflict(err);
      if (conflict) {
        setState({ kind: "conflict", body: conflict, phone: state.phone });
        return;
      }
      // 403 lands here (token missing phone_number despite refresh — rare).
      setState({
        kind: "otp_input",
        phone: state.phone,
        error: t("phone_link_failed")
      });
    }
  }

  if (state.kind === "conflict") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={t("phone_taken")}
        footer={
          <>
            <button type="button" className="c-btn" onClick={() => setState({ kind: "idle" })}>{t("phone_other")}</button>
            <button type="button" className="c-btn c-btn--outline" onClick={onClose}>{common("close")}</button>
          </>
        }
      >
        <p className="c-soft">{conflictCopy(state.body.code)}</p>
        <p className="c-num">{formatPhonePretty(state.phone)}</p>
      </Sheet>
    );
  }

  if (state.kind === "linked") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={t("phone_done")}
        footer={<button type="button" className="c-btn" onClick={onClose}>{common("done")}</button>}
      >
        <p className="c-soft">
          {t.rich("phone_done_body", {
            phone: () => <span className="c-num" style={{ color: "var(--c-ink)" }}>{formatPhonePretty(state.provider.subject)}</span>
          })}
        </p>
      </Sheet>
    );
  }

  if (state.kind === "otp_input" || state.kind === "confirming") {
    const confirming = state.kind === "confirming";
    const error = state.kind === "otp_input" ? state.error : null;
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={common("code_title")}
        footer={
          <>
            <button
              type="submit"
              form="phone-sheet-otp"
              className="c-btn"
              disabled={otp.join("").length !== OTP_LENGTH || confirming}
            >
              {common(confirming ? "confirming" : "confirm")}
            </button>
            <button type="button" className="c-btn c-btn--outline" disabled={confirming} onClick={() => setState({ kind: "idle" })}>
              {t("phone_change_number")}
            </button>
          </>
        }
      >
        <p className="c-soft">
          {common.rich("code_sent_to", {
            phone: () => <span className="c-num" style={{ color: "var(--c-ink)" }}>{formatPhonePretty(state.phone)}</span>
          })}
        </p>
        <form id="phone-sheet-otp" onSubmit={onSubmitOtp} className="c-form">
          <OtpGrid
            value={otp}
            onChange={(next) => {
              setOtp(next);
              if (state.kind === "otp_input" && state.error) setState({ ...state, error: null });
            }}
            error={Boolean(error)}
            disabled={confirming}
          />
          {error ? <p role="alert" className="c-error">{error}</p> : null}
        </form>
      </Sheet>
    );
  }

  if (state.kind === "firebase_error") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={t("phone_failed")}
        footer={
          <>
            <button type="button" className="c-btn" onClick={() => setState({ kind: "idle" })}>{t("phone_retry")}</button>
            <button type="button" className="c-btn c-btn--outline" onClick={onClose}>{common("not_now")}</button>
          </>
        }
      >
        <p role="alert" className="c-soft">{state.message}</p>
      </Sheet>
    );
  }

  const submitting = state.kind === "preflighting";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t(initialPhone ? "phone_change" : "phone_add")}
      footer={
        <button type="submit" form="phone-sheet-form" className="c-btn" disabled={digits.length !== 8 || submitting}>
          {common(submitting ? "sending" : "send_code")}
        </button>
      }
    >
      <p className="c-soft">{t("phone_intro")}</p>
      <form id="phone-sheet-form" onSubmit={onSubmitPhone}>
        <Input
          label={common("phone_label")}
          mono
          prefix="+56 9"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="1234 5678"
          value={formatLocalPhone(digits)}
          onChange={(event) => setDigits(event.target.value.replace(/\D/g, "").slice(0, 8))}
          disabled={submitting}
        />
      </form>
    </Sheet>
  );
}
