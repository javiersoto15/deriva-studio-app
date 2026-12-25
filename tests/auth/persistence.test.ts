import assert from "node:assert/strict";
import test from "node:test";
import { useBrowserSdk } from "./browser-sdk";

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";

// Dropping or reordering a store signs out every member who has a session in it.
test("sessions are kept where getAuth() has always kept them", async () => {
  Object.assign(globalThis, { window: globalThis, location: { hostname: "localhost" } });
  const sdk = useBrowserSdk();
  let options: { persistence?: unknown[] } = {};
  const { initializeAuth } = sdk;
  sdk.initializeAuth = (app: unknown, given: typeof options) => {
    options = given;
    return initializeAuth(app, given);
  };
  (await import("../../src/auth/firebase")).getFirebaseAuth();
  const stores = [sdk.indexedDBLocalPersistence, sdk.browserLocalPersistence, sdk.browserSessionPersistence];
  assert.equal(options.persistence?.length, stores.length);
  stores.forEach((store, index) => assert.equal(options.persistence?.[index], store));
});
