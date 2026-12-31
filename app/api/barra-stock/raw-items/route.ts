import { revalidateTag } from "next/cache";
import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
  readJsonBody
} from "../../../../src/server/barra-stock-proxy";

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (!body) {
    return invalidProxyRequest("invalid_request", "Falta el cuerpo de la solicitud.");
  }
  const response = await forwardStockRequest(request, "/admin/stock/raw-items", {
    method: "POST",
    body
  });
  if (response.ok) revalidateTag("menu", { expire: 0 });
  return response;
}
