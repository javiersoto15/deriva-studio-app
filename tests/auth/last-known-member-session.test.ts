import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { deleteApp, getApps } from "firebase/app";
import { createElement } from "react";
import { useBrowserSdk } from "./browser-sdk";
import { mount, until } from "./react-root";

process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";
useBrowserSdk();

// The real Firebase SDK and AuthProvider over one fake browser storage.
const KEY = "deriva.last-known-member";
const SESSION = "firebase:authUser:key:[DEFAULT]";
const storage = new Map<string, string>();
const storageListeners = new Set<(event: object) => void>();
let failRemovals = false;
Object.assign(globalThis, {
  window: globalThis,
  HTMLIFrameElement: class {},
  localStorage: {
    get length() {
      return storage.size;
    },
    key: (index: number) => [...storage.keys()][index] ?? null,
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem(key: string) {
      if (failRemovals && key === SESSION) throw new Error("storage");
      storage.delete(key);
    }
  },
  location: { hostname: "localhost", href: "https://example.test/", pathname: "/cartera" },
  addEventListener: (type: string, listener: (event: object) => void) =>
    type === "storage" && storageListeners.add(listener),
  removeEventListener: (_: string, listener: (event: object) => void) => storageListeners.delete(listener)
});
const removeElsewhere = (key: string) => {
  const oldValue = storage.get(key);
  storage.delete(key);
  for (const listener of storageListeners) listener({ key, oldValue, newValue: null, storageArea: localStorage });
};

let answerLookup: (response: Response) => void;
beforeEach(async () => {
  storage.clear();
  failRemovals = false;
  await Promise.all(getApps().map(deleteApp));
  const answer = new Promise<Response>((resolve) => (answerLookup = resolve));
  globalThis.fetch = (async () => (await answer).clone()) as typeof fetch;
});
const accept = (uid: string) => answerLookup(Response.json({ users: [{ localId: uid, providerUserInfo: [] }] }));
const reject = (message: string) =>
  answerLookup(Response.json({ error: { code: 400, message } }, { status: 400 }));

const signedIn = (uid: string) =>
  storage.set(
    SESSION,
    JSON.stringify({
      uid,
      emailVerified: false,
      isAnonymous: false,
      providerData: [],
      stsTokenManager: { refreshToken: "r", accessToken: "a", expirationTime: Date.now() + 3_600_000 },
      createdAt: "1",
      lastLoginAt: "1",
      apiKey: "key",
      appName: "[DEFAULT]"
    })
  );
const remembered = (uid: string) => {
  const at = Date.now();
  storage.set(KEY, JSON.stringify({ version: 1, uid, identity: { name: "Ana", code: "487219", at }, balance: { points: 423, at } }));
};

async function openPage() {
  const { AuthProvider, useAuth } = await import("../../src/auth/provider");
  const { lastKnownMember } = await import("../../src/auth/last-known-member");
  let auth: ReturnType<typeof useAuth> | undefined;
  const Probe = () => {
    auth = useAuth();
    return null;
  };
  const close = await mount(createElement(AuthProvider, null, createElement(Probe)), () => auth !== undefined);
  return { auth: () => auth!, shown: () => lastKnownMember.get()?.identity?.name, close };
}
const erased = async (page: Awaited<ReturnType<typeof openPage>>) => {
  await until(() => !storage.has(KEY) && page.shown() === undefined);
  assert.equal(storage.has(KEY), false);
  assert.equal(page.shown(), undefined);
};

test("it is shown while Firebase is still checking the session", async () => {
  signedIn("a");
  remembered("a");
  const page = await openPage();
  await until(() => page.shown() !== undefined);
  assert.equal(page.shown(), "Ana");
  assert.equal(page.auth().status, "loading");
  accept("a");
  await until(() => page.auth().status === "authenticated");
  assert.equal(page.shown(), "Ana");
  page.close();
});

test("signing out erases it", async () => {
  signedIn("a");
  remembered("a");
  const page = await openPage();
  accept("a");
  await until(() => page.auth().status === "authenticated");
  await page.auth().signOut();
  await erased(page);
  page.close();
});

for (const [what, code] of [
  ["disabled", "USER_DISABLED"],
  ["deleted", "USER_NOT_FOUND"],
  ["revoked", "TOKEN_EXPIRED"]
]) {
  test(`a ${what} account erases it`, async () => {
    signedIn("a");
    remembered("a");
    const page = await openPage();
    await until(() => page.shown() !== undefined);
    reject(code);
    await erased(page);
    page.close();
  });
}

test("a session the API rejects erases it, even if Firebase cannot sign out", async () => {
  const { endSessionAndReturnToInicio } = await import("../../src/auth/expire-session");
  signedIn("a");
  remembered("a");
  const page = await openPage();
  accept("a");
  await until(() => page.auth().status === "authenticated");
  failRemovals = true;
  await endSessionAndReturnToInicio({ reason: "expired" });
  await erased(page);
  page.close();
});

test("signing out in another tab hides it during the load and erases it", async () => {
  signedIn("a");
  remembered("a");
  const page = await openPage();
  await until(() => page.shown() !== undefined);
  removeElsewhere(SESSION);
  removeElsewhere(KEY);
  assert.equal(page.shown(), undefined, "Firebase is still loading");
  accept("a");
  await until(() => page.auth().status === "anonymous");
  await erased(page);
  page.close();
});

test("a session removed while the app was closed is never shown and is erased", async () => {
  remembered("a");
  const { lastKnownMember } = await import("../../src/auth/last-known-member");
  const seen: unknown[] = [];
  const stop = lastKnownMember.subscribe(() => seen.push(lastKnownMember.get()));
  const page = await openPage();
  await erased(page);
  stop();
  assert.deepEqual(seen.filter(Boolean), []);
  page.close();
});

test("someone else's session on this device never shows it", async () => {
  signedIn("b");
  remembered("a");
  const page = await openPage();
  await erased(page);
  assert.equal(page.auth().status, "loading");
  accept("b");
  await until(() => page.auth().status === "authenticated");
  assert.equal(page.shown(), undefined);
  page.close();
});
