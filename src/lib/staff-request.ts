import { getFirebaseAuth } from "../auth/firebase";

type RequestErrorClass = new (
  status: number | null,
  code: string,
  body: unknown,
  ambiguous: boolean,
) => Error;

/**
 * Authenticated JSON client for one admin proxy prefix. Failures throw
 * `RequestError`; `ambiguous` means the write may have reached the backend.
 */
export function createStaffRequest(prefix: string, RequestError: RequestErrorClass) {
  return async function request<T>(
    path: string,
    init: RequestInit,
    parse: (v: unknown) => T,
  ): Promise<T> {
    let token: string | undefined;
    try {
      token = await getFirebaseAuth().currentUser?.getIdToken();
    } catch {
      throw new RequestError(401, "session_expired", null, false);
    }
    if (!token) throw new RequestError(401, "session_expired", null, false);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(prefix + path, {
        ...init,
        cache: "no-store",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token}`,
          ...init.headers,
        },
      });
      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new RequestError(response.status, "invalid_response", null, true);
      }
      if (!response.ok)
        throw new RequestError(
          response.status,
          body && typeof body === "object" && "code" in body
            ? String(body.code)
            : "request_failed",
          body,
          response.status >= 500 ||
            response.status === 408 ||
            response.status === 429,
        );
      try {
        return parse(body);
      } catch {
        throw new RequestError(502, "invalid_response", body, true);
      }
    } catch (error) {
      if (error instanceof RequestError) throw error;
      throw new RequestError(null, "network_error", null, true);
    } finally {
      clearTimeout(timer);
    }
  };
}
