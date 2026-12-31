import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  invalidProxyRequest,
  UUID,
} from "../../../../../src/server/barra-stock-proxy";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ receiptId: string }> },
) {
  const id = (await params).receiptId;
  if (!UUID.test(id)) return invalidProxyRequest("invalid_receipt_id", "La recepción no es válida.");
  return forwardStockRequest(request, `/admin/kitchen-stock/receipts/${id}`);
}
