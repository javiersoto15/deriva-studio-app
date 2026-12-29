import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
  readJsonBody
} from "../../../../../../src/server/barra-stock-proxy";

/** One opaque path segment, so an id can never select another backend route. */
function exceptionSegment(id: string): string | null {
  return /^[A-Za-z0-9_.:~-]{1,200}$/.test(id) && !/^\.+$/.test(id) ? encodeURIComponent(id) : null;
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const segment = exceptionSegment((await params).id);
  if (!segment) return invalidProxyRequest("invalid_input", "La entrada por revisar no es válida.");
  const body = await readJsonBody(request);
  if (!body) return invalidProxyRequest("invalid_input", "Faltan los datos de la revisión.");
  return forwardStockRequest(request, `/staff/attendance/exceptions/${segment}`, { method: "POST", body });
}
