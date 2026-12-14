import { type NextRequest } from "next/server";
import { forwardKitchenWrite } from "../../../../src/server/kitchen-stock-proxy";
import {
  forwardStockRequest,
  invalidProxyRequest,
} from "../../../../src/server/barra-stock-proxy";

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/** Confirmed kitchen deliveries, newest first. Only `before` and `limit` pass through. */
export function GET(request: NextRequest) {
  const query = new URLSearchParams();
  const before = request.nextUrl.searchParams.get("before");
  const limit = request.nextUrl.searchParams.get("limit");
  if (before !== null) {
    if (!UUID.test(before)) return invalidProxyRequest("invalid_cursor", "La página no es válida.");
    query.set("before", before);
  }
  if (limit !== null) {
    if (!/^\d{1,3}$/.test(limit)) return invalidProxyRequest("invalid_cursor", "La página no es válida.");
    query.set("limit", limit);
  }
  return forwardStockRequest(request, `/admin/kitchen-stock/receipts${query.size ? "?" + query.toString() : ""}`);
}

/** Confirm a delivery once. The caller's exact body (with its request_id) is forwarded unchanged. */
export function POST(request: NextRequest) {
  return forwardKitchenWrite(request, "/admin/kitchen-stock/receipts");
}
