import assert from "node:assert/strict";
import test from "node:test";

import { AuthUnavailableError, SessionTimeoutError, getMemberToken } from "../../src/auth/member-token";

type FakeUser = { getIdToken: (forceRefresh?: boolean) => Promise<string> };

// Mirrors Firebase: currentUser is null until the stored session is restored.
function fakeAuth(initial: FakeUser | null = null) {
  let release = () => {};
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  const auth = {
    currentUser: initial,
    authStateReady: () => (auth.currentUser ? Promise.resolve() : ready),
    restore(user: FakeUser | null) {
      auth.currentUser = user;
      release();
    }
  };
  return auth;
}
const user = (token: string): FakeUser => ({ getIdToken: async () => token });
const rejecting = (code: string): FakeUser => ({
  getIdToken: async () => {
    throw Object.assign(new Error(code), { code });
  }
});

test("a request made before the session is restored waits for its token", async () => {
  const auth = fakeAuth();
  const pending = getMemberToken({ auth });
  auth.restore(user("restored"));
  assert.equal(await pending, "restored");
});

test("simultaneous first requests all get the token", async () => {
  const auth = fakeAuth();
  const pending = Promise.all([1, 2, 3, 4].map(() => getMemberToken({ auth })));
  auth.restore(user("restored"));
  assert.deepEqual(await pending, ["restored", "restored", "restored", "restored"]);
});

test("a restored session answers without waiting, even past a zero budget", async () => {
  assert.equal(await getMemberToken({ auth: fakeAuth(user("now")), timeoutMs: 0 }), "now");
});

test("signed out is null, not an error", async () => {
  const auth = fakeAuth();
  auth.restore(null);
  assert.equal(await getMemberToken({ auth }), null);
});

test("an account switch while waiting uses the account that is signed in", async () => {
  const auth = fakeAuth();
  const pending = getMemberToken({ auth });
  auth.restore(user("first"));
  auth.currentUser = user("second");
  assert.equal(await pending, "second");
});

test("Firebase hanging fails in bounded time as unknown, never as signed out", async () => {
  await assert.rejects(getMemberToken({ auth: fakeAuth(), timeoutMs: 5 }), SessionTimeoutError);
  assert.ok(new SessionTimeoutError() instanceof AuthUnavailableError);
});

test("no network during a refresh is unknown; a rejected session is not", async () => {
  await assert.rejects(
    getMemberToken({ auth: fakeAuth(rejecting("auth/network-request-failed")) }),
    AuthUnavailableError
  );
  for (const code of ["auth/user-token-expired", "auth/user-disabled", "auth/token-expired"]) {
    await assert.rejects(
      getMemberToken({ auth: fakeAuth(rejecting(code)) }),
      (err: unknown) => !(err instanceof AuthUnavailableError) && (err as { code: string }).code === code
    );
  }
});

test("forceRefresh reaches Firebase", async () => {
  let forced: boolean | undefined;
  const auth = fakeAuth({
    getIdToken: async (force) => {
      forced = force;
      return "t";
    }
  });
  await getMemberToken({ auth, forceRefresh: true });
  assert.equal(forced, true);
});
