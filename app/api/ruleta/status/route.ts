// /api/ruleta/status — live prize stock and next-spin chances for /ruleta.
// A thin, never-cached read-through to Go's public status endpoint. The body
// is validated and re-emitted in the same wire shape; anything unexpected
// becomes 503 so the page never shows invented odds. No visitor data (IP,
// cookies, headers) is forwarded.

import { connection, NextResponse } from "next/server";
import { parseStatusBody, statusToWire } from "../../../../src/lib/tgc-ruleta";

const TIMEOUT_MS = 5000;
const NO_STORE = { "cache-control": "no-store, max-age=0" };

function baseUrl(): string {
  const explicit = process.env.INTERNAL_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit;
  return process.env.DERIVA_BACKEND_PROXY_URL ?? "http://localhost:8080";
}

function fail(status: 410 | 503) {
  return NextResponse.json({ error: status === 410 ? "closed" : "unavailable" }, { status, headers: NO_STORE });
}

export async function GET(): Promise<NextResponse> {
  await connection(); // always per request, never prerendered
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(new URL("/public/campaigns/tgc/roulette/status", baseUrl()), {
      headers: { accept: "application/json" },
      cache: "no-store",
      signal: controller.signal
    });
    if (res.status === 410) return fail(410);
    if (res.status !== 200) return fail(503);
    const data = parseStatusBody(await res.json().catch(() => null));
    if (!data) return fail(503);
    return NextResponse.json(statusToWire(data), { headers: NO_STORE });
  } catch {
    return fail(503);
  } finally {
    clearTimeout(timer);
  }
}
