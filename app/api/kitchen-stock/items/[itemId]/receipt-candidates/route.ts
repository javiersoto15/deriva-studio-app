import { type NextRequest } from "next/server";
import { kitchenIdSegment } from "../../../../../../src/server/kitchen-stock-proxy";
import {
  forwardStockRequest,
  invalidProxyRequest,
} from "../../../../../../src/server/barra-stock-proxy";

/** Stock evidence around a delivery: unclaimed additions and physical counts. Read-only. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ itemId: string }> },
) {
  const id = kitchenIdSegment((await params).itemId);
  if (!id) return invalidProxyRequest("invalid_item_id", "El ingrediente no es válido.");
  const search = request.nextUrl.searchParams;
  const query = new URLSearchParams();
  const receivedAt = search.get("received_at");
  if (receivedAt !== null) {
    if (receivedAt.length > 40 || Number.isNaN(Date.parse(receivedAt)))
      return invalidProxyRequest("invalid_received_at", "La hora de llegada no es válida.");
    query.set("received_at", receivedAt);
  }
  const quantity = search.get("quantity");
  if (quantity !== null) {
    if (!/^\d{1,9}(\.\d{1,3})?$/.test(quantity))
      return invalidProxyRequest("invalid_quantity", "La cantidad no es válida.");
    query.set("quantity", quantity);
  }
  const limit = search.get("limit");
  if (limit !== null) {
    if (!/^\d{1,3}$/.test(limit)) return invalidProxyRequest("invalid_limit", "El límite no es válido.");
    query.set("limit", limit);
  }
  return forwardStockRequest(
    request,
    `/admin/kitchen-stock/items/${id}/receipt-candidates${query.size ? "?" + query.toString() : ""}`,
  );
}
