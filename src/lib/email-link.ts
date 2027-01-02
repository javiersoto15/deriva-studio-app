export type EmailLinkMode = "signIn" | "verifyEmail";
export type EmailLinkProblem = "expired" | "other_device" | "offline" | "failed";

/** The two links the app handles. Anything else, such as a password reset, is not ours to run. */
export function emailLinkMode(params: URLSearchParams): EmailLinkMode | null {
  if (params.getAll("mode").length !== 1 || params.getAll("oobCode").length !== 1) return null;
  const mode = params.get("mode");
  return params.get("oobCode") && (mode === "signIn" || mode === "verifyEmail") ? mode : null;
}

/** What the member can be told about a link that failed. No failure proves the email was confirmed. */
export function emailLinkProblem(code: string): EmailLinkProblem {
  switch (code) {
    case "auth/invalid-action-code":
    case "auth/expired-action-code":
    case "auth/invalid-email-link":
      return "expired";
    // Firebase needs the address that asked for the link, kept on that device.
    case "auth/missing-email":
    case "auth/invalid-email":
      return "other_device";
    case "auth/network-request-failed":
      return "offline";
    default:
      return "failed";
  }
}
