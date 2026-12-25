import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { until } from "./react-root";

process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";

const sent: { path: string; authorization: string | null }[] = [];
globalThis.fetch = (async (input: Request) => {
  sent.push({ path: new URL(input.url).pathname, authorization: input.headers.get("authorization") });
  return Response.json({});
}) as typeof fetch;

const load = async () => {
  const [{ apiClient }, { getFirebaseAuth }, { AuthUnavailableError }, { useToast }] = await Promise.all([
    import("../../src/api/client"),
    import("../../src/auth/firebase"),
    import("../../src/auth/member-token"),
    import("../../src/lib/useToast")
  ]);
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  return { apiClient, auth, AuthUnavailableError, useToast };
};

// Puts a session on the real Auth instance the client reads.
const member = (getIdToken: () => Promise<string>) => ({ getIdToken, _stopProactiveRefresh() {} });
const rejecting = (code: string) =>
  member(async () => {
    throw Object.assign(new Error(code), { code });
  });
function setUser(auth: object, user: ReturnType<typeof member> | null) {
  (auth as { currentUser: unknown }).currentUser = user;
}

beforeEach(() => {
  sent.length = 0;
});

test("member requests carry the token; public ones never do", async () => {
  const { apiClient, auth } = await load();
  setUser(auth, member(async () => "token"));
  await apiClient.GET("/me");
  await apiClient.GET("/public/menu");
  await apiClient.GET("/menu");
  assert.deepEqual(sent, [
    { path: "/me", authorization: "Bearer token" },
    { path: "/public/menu", authorization: null },
    { path: "/menu", authorization: null }
  ]);
});

test("public requests do not wait for Firebase", async () => {
  const { apiClient, auth } = await load();
  setUser(auth, null);
  const original = auth.authStateReady;
  auth.authStateReady = () => new Promise(() => {});
  try {
    await apiClient.GET("/public/menu");
  } finally {
    auth.authStateReady = original;
  }
  assert.equal(sent.length, 1);
});

test("no network: the member request is not sent and the session is kept", async () => {
  const { apiClient, auth, AuthUnavailableError, useToast } = await load();
  setUser(auth, rejecting("auth/network-request-failed"));
  await assert.rejects(apiClient.GET("/me"), AuthUnavailableError);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(sent, []);
  assert.equal(useToast.getState().pendingRedirect, null);
  assert.notEqual(auth.currentUser, null);
});

test("a rejected session still ends and returns to /inicio", async () => {
  const { apiClient, auth, useToast } = await load();
  setUser(auth, rejecting("auth/user-token-expired"));
  await apiClient.GET("/me");
  await until(() => useToast.getState().pendingRedirect !== null);
  assert.equal(sent[0]?.authorization, null);
  assert.equal(useToast.getState().pendingRedirect, "/inicio");
  assert.equal(auth.currentUser, null);
});
