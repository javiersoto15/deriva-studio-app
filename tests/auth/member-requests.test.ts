import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement, type ReactNode } from "react";
import { mount, settle, until } from "./react-root";

process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";

const sent: { path: string; authorization: string | null }[] = [];
globalThis.fetch = (async (input: Request | string, init?: RequestInit) => {
  const request = new Request(input, init);
  sent.push({ path: new URL(request.url).pathname, authorization: request.headers.get("authorization") });
  return Response.json({});
}) as typeof fetch;

const online = new Set<() => void>();
Object.assign(globalThis, {
  window: {
    HTMLIFrameElement: class {},
    location: { hostname: "localhost", pathname: "/cartera" },
    addEventListener: (type: string, listener: () => void) => type === "online" && online.add(listener),
    removeEventListener: (_: string, listener: () => void) => online.delete(listener)
  }
});

const load = async () => {
  const modules = await Promise.all([
    import("../../src/api/hooks"),
    import("../../src/api/QueryProvider"),
    import("../../src/auth/RequireAuth"),
    import("../../src/auth/use-auth"),
    import("../../src/auth/member-token"),
    import("../../src/auth/firebase"),
    import("../../src/lib/useToast")
  ]);
  const [hooks, queryProvider, { RequireAuth }, , tokens, { getFirebaseAuth }, { useToast }] = modules;
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  return { hooks, ...queryProvider, RequireAuth, ...tokens, auth, useToast };
};
const setUser = (auth: object, getIdToken: (() => Promise<string>) | null) => {
  (auth as { currentUser: unknown }).currentUser = getIdToken && { getIdToken, _stopProactiveRefresh() {} };
};
const newClient = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });

// Runs one hook the way a page does and returns the resulting query error.
async function runHook(hook: () => { error: unknown; isPending: boolean }) {
  let error: unknown;
  let done = false;
  const Probe = () => {
    const query = hook();
    error = query.error;
    done = !query.isPending;
    return null;
  };
  const tree = createElement(QueryClientProvider, { client: newClient() }, createElement(Probe));
  const unmount = await mount(tree, () => done);
  unmount();
  return error;
}

beforeEach(() => {
  sent.length = 0;
});

test("signed out: member requests are not sent, public ones are", async () => {
  const { hooks, auth, SignedOutError } = await load();
  setUser(auth, null);
  const typed = await runHook(() => hooks.useCurrentMember());
  const plain = await runHook(() => hooks.useFavorites());
  assert.ok(typed instanceof SignedOutError);
  assert.ok(plain instanceof SignedOutError);
  assert.deepEqual(sent, []);
  await runHook(() => hooks.useMenuItems());
  await runHook(() => hooks.useOriginCard("x"));
  assert.deepEqual(sent, [
    { path: "/menu", authorization: null },
    { path: "/menu/origins/x", authorization: null }
  ]);
});

test("the companion menu never waits for the session", async () => {
  const { hooks, auth } = await load();
  setUser(auth, async () => "token");
  await runHook(() => hooks.useCompanionMenu());
  assert.deepEqual(sent, [{ path: "/public/menu", authorization: null }]);
});

test("no network: plain member requests are not sent either", async () => {
  const { hooks, auth, AuthUnavailableError } = await load();
  setUser(auth, async () => {
    throw Object.assign(new Error("offline"), { code: "auth/network-request-failed" });
  });
  assert.ok((await runHook(() => hooks.useFavorites())) instanceof AuthUnavailableError);
  assert.deepEqual(sent, []);
});

test("signed in: plain member requests carry the token", async () => {
  const { hooks, auth } = await load();
  setUser(auth, async () => "token");
  await runHook(() => hooks.useFavorites());
  assert.deepEqual(sent, [{ path: "/me/favorites", authorization: "Bearer token" }]);
});

test("signed out goes to /inicio without a message; a real 401 still says the session expired", async () => {
  const { handleGlobalError, SignedOutError, useToast } = await load();
  useToast.getState().setPendingRedirect(null);
  handleGlobalError(new SignedOutError());
  assert.equal(useToast.getState().pendingRedirect, "/inicio");
  assert.deepEqual(useToast.getState().toasts, []);

  useToast.getState().setPendingRedirect(null);
  handleGlobalError(new Error("GET /me/favorites failed: 401"));
  await until(() => useToast.getState().pendingRedirect !== null);
  assert.equal(useToast.getState().pendingRedirect, "/inicio");
  assert.equal(useToast.getState().toasts[0]?.line, "SESIÓN EXPIRADA");
  useToast.getState().clear();
});

test("signed out on a sign-in page stays there", async () => {
  const { handleGlobalError, SignedOutError, useToast } = await load();
  const { location } = globalThis.window;
  try {
    for (const pathname of ["/ingresar", "/ingresar/verificar", "/inicio"]) {
      location.pathname = pathname;
      useToast.getState().setPendingRedirect(null);
      handleGlobalError(new SignedOutError());
      assert.equal(useToast.getState().pendingRedirect, null, pathname);
    }
  } finally {
    location.pathname = "/cartera";
  }
});

test("only failures a second try can fix are retried, once", async () => {
  const { QueryProvider, AuthUnavailableError, SessionTimeoutError, SignedOutError } = await load();
  const failures = {
    signedOut: new SignedOutError(),
    timeout: new SessionTimeoutError(),
    network: new AuthUnavailableError("offline"),
    server: new Error("GET /me failed: 503")
  };
  const runs: Record<string, number> = {};
  const Probe = ({ name, error }: { name: string; error: Error }) => {
    useQuery({
      queryKey: [name],
      retryDelay: 0,
      gcTime: 0, // the default would keep the test process alive for minutes
      queryFn: () => {
        runs[name] = (runs[name] ?? 0) + 1;
        throw error;
      }
    });
    return null;
  };
  const probes = Object.entries(failures).map(([name, error]) => createElement(Probe, { key: name, name, error }));
  const unmount = await mount(
    createElement(QueryProvider, null, ...probes),
    () => runs.network === 2 && runs.server === 2
  );
  assert.deepEqual(runs, { signedOut: 1, timeout: 1, network: 2, server: 2 });
  unmount();
});

test("requests that were never sent run again when the member is known and when the network returns", async () => {
  const { RequireAuth, AuthUnavailableError, auth } = await load();
  const { AuthProvider } = await import("../../src/auth/provider");
  setUser(auth, async () => "token");
  // Firebase answers after the page's first requests gave up.
  const listen = auth.onAuthStateChanged.bind(auth);
  auth.onAuthStateChanged = ((next: () => void) => {
    setTimeout(() => listen(next), 5);
    return () => {};
  }) as never;
  const runs = { unsent: 0, failed: 0 };
  const Probe = () => {
    useQuery({
      queryKey: ["unsent"],
      queryFn: () => {
        runs.unsent += 1;
        throw new AuthUnavailableError("offline");
      }
    });
    useQuery({
      queryKey: ["failed"],
      queryFn: () => {
        runs.failed += 1;
        throw new Error("500");
      }
    });
    return null;
  };
  const tree: ReactNode = createElement(
    AppRouterContext.Provider,
    { value: { replace() {} } as never },
    createElement(
      PathnameContext.Provider,
      { value: "/cartera" },
      createElement(
        QueryClientProvider,
        { client: newClient() },
        createElement(AuthProvider, null, createElement(Probe), createElement(RequireAuth))
      )
    )
  );
  const unmount = await mount(tree, () => runs.unsent === 2);
  // Once on mount, before Firebase answered, and once when it did.
  assert.deepEqual(runs, { unsent: 2, failed: 1 });
  online.forEach((listener) => listener());
  await until(() => runs.unsent === 3);
  await settle();
  assert.deepEqual(runs, { unsent: 3, failed: 1 });
  unmount();
});
