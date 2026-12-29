import { type NextRequest } from "next/server";
import { forwardStockRequest, invalidProxyRequest } from "../../../../../src/server/barra-stock-proxy";
import { isMonth } from "../../../../../src/staff/attendance";

export function GET(request: NextRequest) {
  const months = request.nextUrl.searchParams.getAll("month");
  if (months.length !== 1 || !isMonth(months[0])) return invalidProxyRequest("invalid_input", "El mes no es válido.");
  return forwardStockRequest(request, `/staff/attendance/team?month=${months[0]}`);
}
