import { type Auth } from "firebase/auth";
import { getFirebaseAuth } from "./firebase";

// How long a member request waits for Firebase to restore the stored session.
// Covers a token refresh plus an account lookup on a slow phone connection.
// It is a ceiling, not a delay: requests go out the moment Firebase answers.
export const AUTH_READY_TIMEOUT_MS = 10_000;

// "We could not find out who this is" (Firebase hanging, storage blocked, no
// network), as opposed to "nobody is signed in" or "the session was rejected".
// It carries no HTTP status on purpose: the global error handler shows the
// connection toast for it and must never end the session.
export class AuthUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AuthUnavailableError";
  }
}

type AuthLike = Pick<Auth, "authStateReady"> & {
  readonly currentUser: { getIdToken: (forceRefresh?: boolean) => Promise<string> } | null;
};

async function waitUntilReady(auth: AuthLike, timeoutMs: number): Promise<void> {
  if (auth.currentUser) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new AuthUnavailableError("Firebase did not restore the session in time")),
      timeoutMs
    );
  });
  try {
    await Promise.race([auth.authStateReady(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// ID token for a member request.
//   string                → signed in
//   null                  → nobody is signed in (or Firebase is not configured)
//   AuthUnavailableError  → unknown; do not send the request, keep the session
//   any other error       → Firebase rejected the session (revoked, expired,
//                           disabled); the caller ends it
export async function getMemberToken({
  auth,
  forceRefresh = false,
  timeoutMs = AUTH_READY_TIMEOUT_MS
}: { auth?: AuthLike; forceRefresh?: boolean; timeoutMs?: number } = {}): Promise<string | null> {
  let resolved: AuthLike;
  try {
    resolved = auth ?? getFirebaseAuth();
  } catch {
    // Firebase not configured in dev.
    return null;
  }
  await waitUntilReady(resolved, timeoutMs);
  const user = resolved.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken(forceRefresh);
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "auth/network-request-failed") {
      throw new AuthUnavailableError("Could not reach Firebase to refresh the session", { cause: err });
    }
    throw err;
  }
}
