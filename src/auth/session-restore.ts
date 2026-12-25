import type { Auth, User } from "firebase/auth";
import { memberOnDevice, trackDeviceAccount } from "./last-known-member";

// While a page loads, Firebase reads the stored session, checks it with Google
// and writes it back. It has no public hook for what goes wrong in that step, so
// this wraps private methods. If an SDK update renames them, members get stock
// Firebase behaviour and tests/auth/session-restore.test.ts fails.
type AuthInternals = {
  currentUser: User | null;
  persistenceManager: { getCurrentUser: () => Promise<User | null> };
  initializeCurrentUser: (resolver?: unknown) => Promise<void>;
  reloadAndSetCurrentUserOrClear: (user: User) => Promise<void>;
  directlySetCurrentUser: (user: User | null) => Promise<void>;
  _onStorageEvent: () => Promise<void>;
};

const protectedInstances = new WeakSet<Auth>();

// Call right after initializeAuth(), before Firebase starts restoring.
export function protectSessionRestore(auth: Auth): void {
  if (protectedInstances.has(auth)) return;
  protectedInstances.add(auth);
  const sdk = auth as unknown as AuthInternals;
  const { initializeCurrentUser, reloadAndSetCurrentUserOrClear, directlySetCurrentUser, _onStorageEvent } =
    sdk;
  if (
    !initializeCurrentUser ||
    !reloadAndSetCurrentUserOrClear ||
    !directlySetCurrentUser ||
    !_onStorageEvent
  ) {
    return;
  }

  trackDeviceAccount(async () => (await sdk.persistenceManager.getCurrentUser())?.uid);

  // The check can take seconds. If another tab signed out or in meanwhile, the
  // write-back would undo that, so what is stored now wins over what was read.
  sdk.reloadAndSetCurrentUserOrClear = async (loaded) => {
    const { uid, refreshToken } = loaded;
    memberOnDevice(uid);
    sdk.directlySetCurrentUser = async (next) => {
      // undefined: storage could not be read, so there is no sign of a change.
      const stored = await sdk.persistenceManager.getCurrentUser().catch(() => undefined);
      const unchanged =
        stored === undefined || (stored?.uid === uid && stored.refreshToken === refreshToken);
      await directlySetCurrentUser.call(sdk, unchanged ? next : stored);
    };
    try {
      await reloadAndSetCurrentUserOrClear.call(sdk, loaded);
    } finally {
      sdk.directlySetCurrentUser = directlySetCurrentUser;
    }
  };

  // Firebase reads another tab's change at once but applies it after the load,
  // when it may be out of date. Read it after the load instead.
  sdk._onStorageEvent = async () => {
    await auth.authStateReady();
    await _onStorageEvent.call(sdk);
  };

  // If restoring throws, Firebase never reports any state and the page stays
  // empty for good, also after a reload.
  sdk.initializeCurrentUser = async (resolver) => {
    try {
      await initializeCurrentUser.call(sdk, resolver);
    } catch (error) {
      // Restored, but the browser could not save it again: carry on signed in.
      if (sdk.currentUser) return;
      if (!isUnreadableSession(error)) throw error;
      await sdk.directlySetCurrentUser(null);
    }
  };
}

// The record was read but is not a session. Storage failures are DOMExceptions
// and must not match: the session behind them may be fine.
function isUnreadableSession(error: unknown): boolean {
  return (
    error instanceof SyntaxError || (error as { code?: unknown } | null)?.code === "auth/internal-error"
  );
}
