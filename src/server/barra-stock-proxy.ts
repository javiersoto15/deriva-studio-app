import { NextResponse, type NextRequest } from "next/server";
import { resolveBackendBaseUrl } from "./backend-url";

const STOCK_PROXY_TIMEOUT_MS = 10_000;

export const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

export function noStoreHeaders(contentType?: string | null): Headers {
  const headers = new Headers();
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("Pragma", "no-cache");
  if (contentType) headers.set("Content-Type", contentType);
  return headers;
}

function jsonError(status: number, message: string, code?: string): NextResponse {
  return NextResponse.json(
    { error: code ?? "stock_proxy_error", message },
    { status, headers: noStoreHeaders("application/json; charset=utf-8") }
  );
}

export function isBearer(value: string | null): value is string {
  return typeof value === "string" && /^Bearer\s+\S+$/i.test(value);
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = STOCK_PROXY_TIMEOUT_MS
): Promise<{ response?: Response; timedOut: boolean }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return { response: await fetch(url, { ...init, signal: controller.signal }), timedOut: false };
  } catch (error) {
    return {
      timedOut: error instanceof DOMException && error.name === "AbortError"
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Forward only the fixed route selected by a server route handler. The
 * browser's bearer is passed through unchanged so Firebase remains the sole
 * source of actor identity; no shared Match Up token is involved.
 */
export async function forwardStockRequest(
  request: NextRequest,
  backendPath: string,
  options: { method: "GET" | "POST" | "PUT" | "PATCH"; body?: string } = { method: "GET" }
): Promise<NextResponse> {
  const authorization = request.headers.get("authorization");
  if (!isBearer(authorization)) {
    return jsonError(401, "Necesitas iniciar sesión para ver el stock.", "missing_bearer");
  }

  const headers = new Headers({
    Accept: "application/json",
    Authorization: authorization
  });
  if (options.body !== undefined) headers.set("Content-Type", "application/json");

  const { response: upstream, timedOut } = await fetchWithTimeout(
    `${resolveBackendBaseUrl()}${backendPath}`,
    {
      method: options.method,
      headers,
      body: options.body,
      cache: "no-store"
    }
  );

  if (!upstream) {
    return jsonError(
      timedOut ? 504 : 502,
      timedOut
        ? "El stock tardó demasiado en responder. Puedes reintentar sin duplicar el ajuste."
        : "No pudimos conectar con el stock. Puedes reintentar sin duplicar el ajuste.",
      timedOut ? "stock_backend_timeout" : "stock_backend_unavailable"
    );
  }

  const responseHeaders = noStoreHeaders(upstream.headers.get("content-type"));
  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

export async function readJsonBody(request: NextRequest): Promise<string | null> {
  const body = await request.text();
  return body.trim().length > 0 ? body : null;
}

export function stockIdSegment(stockId: string): string | null {
  // IDs are canonical `menu:<id>` or `raw:<id>`. Reject path separators and
  // traversal markers before encoding so the proxy always selects a fixed
  // backend route and never turns user input into a backend path.
  if (!/^(?:menu|raw):[^/\\?#]+$/.test(stockId) || stockId.includes("..")) return null;
  return encodeURIComponent(stockId);
}

/** `group_<uuid>` only, so a group write always selects one fixed backend route. */
export function shelfLifeGroupSegment(groupId: string): string | null {
  return /^group_[0-9a-fA-F-]{36}$/.test(groupId) ? groupId : null;
}

/** `lot_<uuid>` only, for the same reason. */
export function stockLotSegment(lotId: string): string | null {
  return /^lot_[0-9a-fA-F-]{36}$/.test(lotId) ? lotId : null;
}

export function invalidProxyRequest(code: string, message: string): Response {
  return new Response(JSON.stringify({ error: code, message }), {
    status: 400,
    headers: { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" }
  });
}
