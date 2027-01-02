"use client";

import { useTranslations } from "next-intl";
import { useCallback } from "react";

// The auth provider reports a code and a Spanish message, or Firebase's own
// English one. Screens show the member's language, so they go by the code.
const KEYS: Record<string, string> = {
  "auth/invalid-phone-number": "invalid_phone",
  "auth/missing-phone-number": "missing_phone",
  "auth/quota-exceeded": "too_many",
  "auth/too-many-requests": "too_many",
  "auth/captcha-check-failed": "captcha",
  "auth/network-request-failed": "network",
  "auth/invalid-verification-code": "invalid_code",
  "auth/invalid-verification-id": "invalid_code",
  "auth/code-expired": "expired_code",
  "auth/no-pending-confirmation": "no_pending",
  "auth/no-pending-link": "no_pending",
  "auth/no-current-user": "signed_out",
  "auth/credential-already-in-use": "in_use",
  "auth/account-exists-with-different-credential": "in_use",
  "auth/popup-blocked": "popup"
};

export function authMessageKey(code: string, fallback = "unknown"): string {
  return KEYS[code] ?? fallback;
}

export function useAuthMessage() {
  const t = useTranslations("authErrors");
  return useCallback((code: string, fallback?: string) => t(authMessageKey(code, fallback)), [t]);
}

/** The member closed the Google or Apple window. That needs no error. */
export function signInCancelled({ code, message }: { code: string; message: string }): boolean {
  return code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request" ||
    // Apple's own sheet reports a dismissal as AuthorizationError 1001.
    /AuthorizationError error 1001|cancell?ed/i.test(message);
}
