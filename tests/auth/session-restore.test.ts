import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { initializeApp } from "firebase/app";
import { useBrowserSdk } from "./browser-sdk";

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";

const sdk = useBrowserSdk();

// One shared localStorage stands for the browser; writing to it directly stands
// for what another tab does.
const storage = new Map<string, string>();
let failWrites = false;
const fakeStorage = {
  get length() {
    return storage.size;
  },
  key: (index: number) => [...storage.keys()][index] ?? null,
  getItem: (key: string) => storage.get(key) ?? null,
  setItem(key: string, value: string) {
    if (failWrites && key.startsWith("firebase:authUser")) throw new Error("quota");
    storage.set(key, value);
  },
  removeItem: (key: string) => void storage.delete(key)
};
Object.assign(globalThis, {
  window: globalThis,
  localStorage: fakeStorage,
  location: { hostname: "localhost", href: "https://example.test/" },
  addEventListener() {},
  removeEventListener() {}
});

// Firebase's account lookup, held open until the test answers it.
let lookupStarted: Promise<void>;
let answerLookup: (response: Response) => void;
beforeEach(() => {
  storage.clear();
  failWrites = false;
  let started = () => {};
  lookupStarted = new Promise((resolve) => (started = resolve));
  const answer = new Promise<Response>((resolve) => (answerLookup = resolve));
  globalThis.fetch = (async () => {
    started();
    return (await answer).clone();
  }) as typeof fetch;
});
const found = (uid: string) => Response.json({ users: [{ localId: uid, providerUserInfo: [] }] });
const rejected = () => Response.json({ error: { code: 400, message: "USER_DISABLED" } }, { status: 400 });

const session = (uid: string, refreshToken = `refresh-${uid}`) => ({
  uid,
  emailVerified: false,
  isAnonymous: false,
  providerData: [],
  stsTokenManager: { refreshToken, accessToken: `access-${refreshToken}`, expirationTime: Date.now() + 3_600_000 },
  createdAt: "1",
  lastLoginAt: "1",
  apiKey: "key",
  appName: "tab"
});

let tabs = 0;
async function openTab(stored: unknown, { listen = true } = {}) {
  const { protectSessionRestore } = await import("../../src/auth/session-restore");
  const name = `tab-${(tabs += 1)}`;
  const key = `firebase:authUser:key:${name}`;
  const save = (value: unknown) =>
    storage.set(key, typeof value === "string" ? value : JSON.stringify(value));
  if (stored) save(stored);
  const auth = sdk.initializeAuth(initializeApp({ apiKey: "key", projectId: "project" }, name), {
    persistence: [sdk.browserLocalPersistence]
  });
  protectSessionRestore(auth);
  const seen: (string | null)[] = [];
  if (listen) auth.onAuthStateChanged((user: { uid: string } | null) => seen.push(user?.uid ?? null));
  return {
    auth,
    seen,
    save,
    signOutElsewhere: () => void storage.delete(key),
    storedSession: () => {
      const value = storage.get(key);
      return value ? (JSON.parse(value) as ReturnType<typeof session>) : null;
    }
  };
}
// Never hang on a tab that stays stuck: that is one of the bugs under test.
const settled = (auth: { authStateReady: () => Promise<void> }) =>
  Promise.race([
    auth.authStateReady().then(() => new Promise((resolve) => setTimeout(resolve, 5))),
    new Promise((_, reject) => setTimeout(() => reject(new Error("the tab is stuck loading")), 10_000).unref())
  ]);

test("a normal load restores the member and keeps the record", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  answerLookup(found("a"));
  await settled(tab.auth);
  assert.deepEqual(tab.seen, ["a"]);
  assert.equal(tab.storedSession()?.uid, "a");
});

test("a sign-out in another tab during the load is not undone", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  tab.signOutElsewhere();
  answerLookup(found("a"));
  await settled(tab.auth);
  assert.deepEqual(tab.seen, [null]);
  assert.equal(tab.storedSession(), null);
});

test("a sign-in as someone else during the load wins over the old account", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  tab.save(session("b"));
  answerLookup(found("a"));
  await settled(tab.auth);
  assert.deepEqual(tab.seen, ["b"]);
  assert.equal(tab.storedSession()?.uid, "b");
});

test("a session that came and went in another tab during the load stays gone", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  tab.save(session("b"));
  // What Firebase's storage listener calls when it notices the change.
  tab.auth.persistenceManager.boundEventHandler();
  await new Promise((resolve) => setTimeout(resolve, 5));
  tab.signOutElsewhere();
  answerLookup(found("a"));
  await settled(tab.auth);
  assert.deepEqual(tab.seen, [null]);
  assert.equal(tab.storedSession(), null);
});

test("a new sign-in to the same account survives the old session being rejected", async () => {
  const tab = await openTab(session("a", "old"));
  await lookupStarted;
  tab.save(session("a", "new"));
  answerLookup(rejected());
  await settled(tab.auth);
  assert.deepEqual(tab.seen, ["a"]);
  assert.equal(tab.storedSession()?.stsTokenManager.refreshToken, "new");
});

test("a rejected session still ends", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  answerLookup(rejected());
  await settled(tab.auth);
  assert.deepEqual(tab.seen, [null]);
  assert.equal(tab.storedSession(), null);
});

test("signing out and in again after the load is untouched", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  answerLookup(found("a"));
  await settled(tab.auth);
  const user = tab.auth.currentUser;
  await sdk.signOut(tab.auth);
  assert.equal(tab.storedSession(), null);
  await sdk.updateCurrentUser(tab.auth, user);
  assert.equal(tab.storedSession()?.uid, "a");
  assert.deepEqual(tab.seen, ["a", null, "a"]);
});

const { stsTokenManager: _removed, ...withoutTokens } = session("a");
for (const [what, record] of [
  ["without tokens", withoutTokens],
  ["that is not JSON", "{broken"]
] as const) {
  test(`a stored session ${what} is cleared instead of leaving the tab stuck`, async () => {
    const tab = await openTab(record);
    await settled(tab.auth);
    assert.deepEqual(tab.seen, [null]);
    assert.equal(tab.storedSession(), null);
  });
}

test("a storage read error is not mistaken for a broken session", async () => {
  const tab = await openTab(session("a"), { listen: false });
  const read = fakeStorage.getItem;
  fakeStorage.getItem = (item) => {
    // Firebase tolerates failures until it has picked a store.
    if (!tab.auth.persistenceManager) return read(item);
    throw new DOMException("Connection lost", "UnknownError");
  };
  try {
    await assert.rejects(tab.auth._initializationPromise, /Connection lost/);
  } finally {
    fakeStorage.getItem = read;
  }
  assert.equal(tab.storedSession()?.uid, "a");
});

test("a member stays signed in when the browser cannot save the restored session", async () => {
  const tab = await openTab(session("a"));
  await lookupStarted;
  failWrites = true;
  answerLookup(found("a"));
  await settled(tab.auth);
  assert.deepEqual(tab.seen, ["a"]);
  assert.equal(tab.storedSession()?.uid, "a");
});

test("the app's own Auth instance is protected", async () => {
  const { getFirebaseAuth } = await import("../../src/auth/firebase");
  initializeApp({ apiKey: "key", projectId: "project" });
  storage.set("firebase:authUser:key:[DEFAULT]", JSON.stringify(withoutTokens));
  await settled(getFirebaseAuth());
  assert.equal(getFirebaseAuth().currentUser, null);
  assert.equal(storage.has("firebase:authUser:key:[DEFAULT]"), false);
});
