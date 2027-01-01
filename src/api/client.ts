import { companionFetch } from "./companion-fetch";
import createClient, { type Middleware } from "openapi-fetch";
import * as Sentry from "@sentry/nextjs";
import { endSessionAndReturnToInicio } from "../auth/expire-session";
import { getFirebaseAuth } from "../auth/firebase";
import { makeRequestId } from "../lib/request-id";
import type { paths } from "./schema";

const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

// Attempts to extract a W3C traceparent from the currently-active Sentry span.
// Without one the backend still gets X-Request-Id for correlation.
function buildTraceparent(): string | undefined {
  const span = Sentry.getActiveSpan();
  if (!span) return undefined;
  try {
    return Sentry.spanToTraceHeader(span);
  } catch {
    return undefined;
  }
}

const tracingMiddleware: Middleware = {
  async onRequest({ request }) {
    request.headers.set("X-Request-Id", makeRequestId());
    const traceparent = buildTraceparent();
    if (traceparent) {
      request.headers.set("traceparent", traceparent);
    }
    return request;
  }
};

const authMiddleware: Middleware = {
  async onRequest({ request }) {
    let current;
    try {
      current = getFirebaseAuth().currentUser;
    } catch {
      // Firebase not configured in dev — skip the header entirely.
      return request;
    }
    if (!current) return request;

    try {
      const token = await current.getIdToken();
      request.headers.set("Authorization", `Bearer ${token}`);
    } catch (err) {
      // getIdToken() throws when the cached token is stale AND the silent
      // refresh fails (revoked refresh token, account deleted, hard network
      // failure on Firebase's token endpoint). The Firebase SDK still
      // believes the user is signed in, but no future API call can succeed
      // — so we end the session here rather than letting the request fly
      // unauthenticated and 401-cascade. The same exit ramp handles the
      // /inicio redirect, toast, and Firebase signOut.
      console.warn("[Deriva] token refresh failed; ending session", err);
      void endSessionAndReturnToInicio({ reason: "refresh-failed" });
    }
    return request;
  }
};

export const apiClient = createClient<paths>({ baseUrl, fetch: companionFetch });
// Order matters: tracing first so the correlation ID is on every request even if
// the auth step throws or short-circuits.
apiClient.use(tracingMiddleware);
apiClient.use(authMiddleware);
