import { type NextRequest } from "next/server";
import { forwardPurchasing } from "../../../../src/server/kitchen-purchasing-proxy";

// Uploads may run OCR; keep the function alive past the default proxy timeout.
export const maxDuration = 60;

type Ctx = { params: Promise<{ path: string[] }> };
const handle = async (request: NextRequest, { params }: Ctx) =>
  forwardPurchasing(request, (await params).path);

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
