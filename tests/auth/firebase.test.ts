import assert from "node:assert/strict";
import test from "node:test";

process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";
process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR = "true";

test("the browser instance has no popup resolver, reaches the emulator and survives a hot reload", async () => {
  Object.assign(globalThis, { window: { location: { hostname: "localhost" } } });
  const first = (await import("../../src/auth/firebase")).getFirebaseAuth();
  assert.equal((first as unknown as { _popupRedirectResolver: unknown })._popupRedirectResolver, null);
  assert.equal(first.emulatorConfig?.port, 9099);

  // A hot reload re-evaluates the module but keeps the Firebase app.
  const reloaded = (await import(`../../src/auth/firebase?${Date.now()}`)) as typeof import("../../src/auth/firebase");
  assert.equal(reloaded.getFirebaseAuth(), first);
  assert.equal(reloaded.getFirebaseAuth(), first);
});
