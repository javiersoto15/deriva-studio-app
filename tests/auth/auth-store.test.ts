import assert from "node:assert/strict";
import test from "node:test";
import type { User } from "firebase/auth";

import { createAuthStore } from "../../src/auth/auth-store";

test("the store publishes real changes once and stops after unsubscribe", () => {
  const store = createAuthStore();
  const seen: string[] = [];
  const unsubscribe = store.subscribe(() => seen.push(store.get().status));
  const user = { uid: "a" } as User;

  assert.deepEqual(store.get(), { user: null, status: "loading" });
  store.set({ user, status: "authenticated" });
  store.set({ user, status: "authenticated" });
  store.set({ user: { uid: "b" } as User, status: "authenticated" });
  store.set({ user: null, status: "anonymous" });
  unsubscribe();
  store.set({ user, status: "authenticated" });

  assert.deepEqual(seen, ["authenticated", "authenticated", "anonymous"]);
});

test("the snapshot is stable between changes, as useSyncExternalStore requires", () => {
  const store = createAuthStore();
  assert.equal(store.get(), store.get());
});
