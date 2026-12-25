import { type NextRequest } from "next/server";
import {
  forwardStockRequest,
  readJsonBody,
  invalidProxyRequest,
} from "../../../../../../src/server/barra-stock-proxy";
import {
  beanIdSegment,
  beanHistoryQuery,
} from "../../../../../../src/server/bean-stock-proxy";
import { revalidateMenuAfterStockSave } from "../../../../../../src/server/menu-revalidation";
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ beanId: string }> },
) {
  const segment = beanIdSegment((await params).beanId);
  if (!segment)
    return invalidProxyRequest("invalid_bean_id", "El grano no es válido.");
  const body = await readJsonBody(request);
  if (!body)
    return invalidProxyRequest(
      "invalid_request",
      "Falta el cuerpo de la solicitud.",
    );
  const response = await forwardStockRequest(
    request,
    `/admin/stock/beans/${segment}/menu-links`,
    { method: "PUT", body },
  );
  if (response.ok) revalidateMenuAfterStockSave();
  return response;
}
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ beanId: string }> },
) {
  const segment = beanIdSegment((await params).beanId);
  if (!segment)
    return invalidProxyRequest("invalid_bean_id", "El grano no es válido.");
  return forwardStockRequest(
    request,
    `/admin/stock/beans/${segment}/menu-links`,
  );
}
