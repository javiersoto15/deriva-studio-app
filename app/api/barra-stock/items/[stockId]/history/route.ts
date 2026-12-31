import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
  stockIdSegment
} from "../../../../../../src/server/barra-stock-proxy";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ stockId: string }> }
) {
  const { stockId } = await params;
  const segment = stockIdSegment(stockId);
  if (!segment) {
    return invalidProxyRequest("invalid_stock_id", "El artículo no es válido.");
  }
  const forwarded = new URLSearchParams();
  for (const [name, min, max] of [["limit", 1, 100], ["before_revision", 1, Number.MAX_SAFE_INTEGER]] as const) {
    const values = request.nextUrl.searchParams.getAll(name);
    if (values.length > 1) {
      return invalidProxyRequest("invalid_history_query", "La consulta del historial no es válida.");
    }
    const value = values[0];
    if (value === undefined) continue;
    if (!/^\d+$/.test(value)) {
      return invalidProxyRequest("invalid_history_query", "La consulta del historial no es válida.");
    }
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      return invalidProxyRequest("invalid_history_query", "La consulta del historial no es válida.");
    }
    forwarded.set(name, String(parsed));
  }
  const query = forwarded.toString();
  return forwardStockRequest(request, `/admin/stock/items/${segment}/history${query ? `?${query}` : ""}`);
}
