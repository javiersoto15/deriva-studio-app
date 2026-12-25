import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import test from "node:test";

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";

// Node resolves firebase/auth to a server build without popups. Use the browser
// build, so these tests exercise Firebase's real popup code.
const require = createRequire(resolve("tests/auth/popup.test.ts"));
const browserSdk = require(resolve("node_modules/@firebase/auth/dist/browser-cjs/index.js"));
require("firebase/auth");
require.cache[require.resolve("firebase/auth")]!.exports = browserSdk;

type FakeResolver = {
  _initialize: () => Promise<unknown>;
  _openPopup: () => Promise<unknown>;
};

const load = async () => {
  Object.assign(globalThis, {
    window: globalThis,
    location: { hostname: "localhost", href: "https://example.test/" }
  });
  const popup = await import("../../src/auth/popup");
  const { getFirebaseAuth } = await import("../../src/auth/firebase");
  return { ...popup, auth: getFirebaseAuth(), resolver: (popup.popupResolver as unknown as () => FakeResolver)() };
};

test("after a preload every tap opens its popup before the tap is over", async () => {
  const { popupResolver, preloadAuthPopup, auth, resolver } = await load();
  const calls: string[] = [];
  resolver._initialize = async () => {
    calls.push("initialize");
    return { registerConsumer() {}, unregisterConsumer() {} };
  };
  resolver._openPopup = async () => {
    calls.push("open");
    throw new Error("closed");
  };
  await preloadAuthPopup();
  assert.deepEqual(calls, ["initialize"]);

  // Twice: Firebase re-checks its cached instance from the second use on.
  for (let tap = 0; tap < 2; tap += 1) {
    calls.length = 0;
    let tapIsOver = false;
    setImmediate(() => {
      tapIsOver = true;
    });
    const result = browserSdk.signInWithPopup(auth, new browserSdk.GoogleAuthProvider(), popupResolver);
    await assert.rejects(result, /closed/);
    assert.deepEqual(calls, ["initialize", "open"]);
    assert.equal(tapIsOver, false);
  }
});

test("a failed preload is silent", async () => {
  const { preloadAuthPopup, resolver } = await load();
  resolver._initialize = async () => {
    throw new Error("offline");
  };
  await preloadAuthPopup();
});

test("every popup call passes the resolver", () => {
  const source = readFileSync("src/auth/provider.tsx", "utf8");
  const calls = source.match(/(?:signIn|link|reauthenticate)With(?:Popup|Redirect)\([^;]*;/g) ?? [];
  assert.equal(calls.length, 3);
  for (const call of calls) assert.match(call, /, popupResolver\);$/);
});
