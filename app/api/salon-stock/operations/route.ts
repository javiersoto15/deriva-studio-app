import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
} from "../../../../src/server/barra-stock-proxy";
export function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.size)
    return invalidProxyRequest("invalid_input", "La consulta no es válida.");
  return forwardStockRequest(request, "/admin/salon-stock/operations");
}
