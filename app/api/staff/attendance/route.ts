import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
  readJsonBody
} from "../../../../src/server/barra-stock-proxy";

const PATH = "/staff/attendance";

export function GET(request: NextRequest) {
  return forwardStockRequest(request, PATH);
}

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (!body) return invalidProxyRequest("invalid_input", "Faltan los datos de la marca.");
  return forwardStockRequest(request, PATH, { method: "POST", body });
}
