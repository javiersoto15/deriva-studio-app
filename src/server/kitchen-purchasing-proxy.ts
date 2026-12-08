import { NextResponse, type NextRequest } from "next/server";
import { resolveStockBackendBaseUrl } from "./barra-stock-proxy";

/**
 * Kitchen purchasing BFF. Every browser path maps to ONE fixed backend route
 * from the table below; IDs are validated before they become path segments,
 * and only allow-listed query parameters are forwarded. The caller's Firebase
 * bearer is passed through unchanged — roles, review rules and stock controls
 * are enforced by the backend, never here.
 */

/** Vercel Functions cap request/response bodies at 4.5 MB. Pilot uploads stay below it. */
export const PURCHASING_UPLOAD_LIMIT_BYTES = 4 * 1024 * 1024;

type Method = "GET" | "POST" | "PATCH" | "PUT";
type BodyKind = "none" | "json" | "invoice" | "csv";
export type PurchasingRoute = {
  backendPath: string;
  query: string[];
  body: BodyKind;
  timeoutMs: number;
  passDisposition?: boolean;
};

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const INVOICE_TYPES = new Set(["application/pdf", "application/xml", "text/xml", "application/octet-stream"]);

const route = (
  backendPath: string,
  body: BodyKind = "none",
  query: string[] = [],
  timeoutMs = 15_000,
  passDisposition = false,
): PurchasingRoute => ({ backendPath, body, query, timeoutMs, passDisposition });

/** Pure resolver so the allow-list is unit-testable without a server. */
export function resolvePurchasingRoute(method: string, segments: string[]): PurchasingRoute | null {
  const [a, b, c, d] = segments;
  const n = segments.length;
  const m = method.toUpperCase() as Method;
  if (a === "invoices") {
    if (n === 1 && m === "GET")
      return route("/admin/kitchen-invoices", "none", ["before", "limit", "supplier_rut", "review_state"]);
    if (n === 1 && m === "POST") return route("/admin/kitchen-invoices", "invoice", [], 60_000);
    if (!b || !SAFE_ID.test(b)) return null;
    const base = `/admin/kitchen-invoices/${b}`;
    if (n === 2 && m === "GET") return route(base);
    if (n === 2 && m === "PATCH") return route(base, "json", [], 20_000);
    if (n === 3 && c === "source" && m === "GET")
      return route(`${base}/source`, "none", ["disposition"], 20_000, true);
    if (n === 3 && c === "approve" && m === "POST") return route(`${base}/approve`, "json", [], 30_000);
    if (n === 3 && c === "cost-impact" && m === "GET") return route(`${base}/cost-impact`, "none", ["service_date"]);
    return null;
  }
  if (a === "settings" && n === 1) {
    if (m === "GET") return route("/admin/kitchen-purchasing/settings");
    if (m === "PATCH") return route("/admin/kitchen-purchasing/settings", "json");
    return null;
  }
  if (a === "ingredients" && n === 3 && m === "GET" && b && SAFE_ID.test(b)) {
    const base = `/admin/kitchen-ingredients/${b}`;
    if (c === "purchase-prices") return route(`${base}/purchase-prices`);
    if (c === "purchase-mappings") return route(`${base}/purchase-mappings`);
    if (c === "receipt-candidates")
      return route(`${base}/receipt-candidates`, "none", ["received_at", "quantity", "limit"]);
    return null;
  }
  if (a === "recipes") {
    if (n === 1 && m === "GET") return route("/admin/kitchen-recipes", "none", ["service_date"]);
    if (n === 1 && m === "POST") return route("/admin/kitchen-recipes", "json");
    if (n === 2 && b === "portion-preview" && m === "POST")
      return route("/admin/kitchen-recipes/portion-preview", "json");
    return null;
  }
  if (a === "reports" && b === "contribution" && n === 2 && m === "POST")
    return route("/admin/kitchen-reports/contribution", "json", [], 30_000);
  if (a === "sales-imports") {
    if (n === 1 && m === "GET") return route("/admin/kitchen-sales-imports");
    if (n === 1 && m === "POST") return route("/admin/kitchen-sales-imports", "csv", [], 60_000);
    if (!b || !UUID.test(b)) return null;
    if (n === 2 && m === "GET") return route(`/admin/kitchen-sales-imports/${b}`, "none", [], 30_000);
    if (n === 3 && c === "review" && m === "PUT")
      return route(`/admin/kitchen-sales-imports/${b}/review`, "json", [], 30_000);
    return null;
  }
  if (a === "catalog" && n === 2 && m === "GET") {
    if (b === "ingredients") return route("/admin/kitchen-stock");
    if (b === "menu") return route("/admin/menu");
    if (b === "menu-ejecutivo") return route("/admin/menu-ejecutivo", "none", ["date"]);
  }
  if (a === "costs" && m === "GET") {
    if (n === 2 && b === "menu")
      return route("/admin/kitchen-costs/menu", "none", ["service_date", "as_of"], 30_000);
    if (n === 4 && d === "timeline" && c && SAFE_ID.test(c)) {
      if (b === "menu-items")
        return route(`/admin/kitchen-costs/menu-items/${c}/timeline`, "none", ["from", "to", "basis"], 30_000);
      if (b === "recipes")
        return route(`/admin/kitchen-costs/recipes/${c}/timeline`, "none", ["from", "to", "basis"], 30_000);
    }
    return null;
  }
  return null;
}

function noStore(contentType?: string | null): Headers {
  const h = new Headers({ "Cache-Control": "no-store, max-age=0", Pragma: "no-cache" });
  if (contentType) h.set("Content-Type", contentType);
  return h;
}
function problem(status: number, code: string, message: string): NextResponse {
  return NextResponse.json({ error: message, code }, { status, headers: noStore("application/json; charset=utf-8") });
}

export async function forwardPurchasing(request: NextRequest, segments: string[]): Promise<NextResponse> {
  const target = resolvePurchasingRoute(request.method, segments);
  if (!target) return problem(404, "unknown_route", "Ruta de compras no disponible.");
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer\s+\S+$/i.test(authorization))
    return problem(401, "missing_bearer", "Necesitas iniciar sesión.");

  const headers = new Headers({ Accept: "application/json", Authorization: authorization });
  let body: BodyInit | undefined;
  if (target.body !== "none") {
    const declared = Number(request.headers.get("content-length") ?? "0");
    if (declared > PURCHASING_UPLOAD_LIMIT_BYTES)
      return problem(413, "upload_too_large", "El archivo supera el límite de 4 MB.");
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > PURCHASING_UPLOAD_LIMIT_BYTES)
      return problem(413, "upload_too_large", "El archivo supera el límite de 4 MB.");
    if (bytes.byteLength === 0) return problem(400, "invalid_request", "Faltan los datos.");
    const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (target.body === "json") headers.set("Content-Type", "application/json");
    else if (target.body === "csv") headers.set("Content-Type", "text/csv");
    else if (INVOICE_TYPES.has(type)) headers.set("Content-Type", type);
    else return problem(415, "unsupported_media_type", "Sube un XML o un PDF.");
    body = bytes;
  }

  const search = new URLSearchParams();
  for (const key of target.query) {
    const value = request.nextUrl.searchParams.get(key);
    if (value !== null && value.length <= 200) search.set(key, value);
  }
  const qs = search.toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), target.timeoutMs);
  let upstream: Response;
  try {
    upstream = await fetch(`${resolveStockBackendBaseUrl()}${target.backendPath}${qs ? "?" + qs : ""}`, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "AbortError";
    return problem(
      timedOut ? 504 : 502,
      timedOut ? "purchasing_backend_timeout" : "purchasing_backend_unavailable",
      timedOut
        ? "Compras tardó demasiado en responder. Revisa el estado antes de reintentar."
        : "No pudimos conectar con compras. Revisa el estado antes de reintentar.",
    );
  } finally {
    clearTimeout(timer);
  }
  const out = noStore(upstream.headers.get("content-type"));
  const disposition = upstream.headers.get("content-disposition");
  if (target.passDisposition && disposition) out.set("Content-Disposition", disposition);
  const retryAfter = upstream.headers.get("retry-after");
  if (retryAfter) out.set("Retry-After", retryAfter);
  return new NextResponse(upstream.body, { status: upstream.status, headers: out });
}
