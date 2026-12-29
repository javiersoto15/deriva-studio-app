import { revalidateTag } from "next/cache";
import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
  readJsonBody,
  stockIdSegment
} from "../../../../../../src/server/barra-stock-proxy";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ stockId: string }> }
) {
  const { stockId } = await params;
  const segment = stockIdSegment(stockId);
  if (!segment) {
    return invalidProxyRequest("invalid_stock_id", "El artículo no es válido.");
  }
  const body = await readJsonBody(request);
  if (!body) {
    return invalidProxyRequest("invalid_request", "Falta el cuerpo de la solicitud.");
  }
  const response = await forwardStockRequest(request, `/admin/stock/items/${segment}/adjustments`, {
    method: "POST",
    body
  });
  if (response.ok) revalidateTag("menu", { expire: 0 });
  return response;
}
