"use server";

// /ruleta — Trading Fest prize roulette. Two thin proxies to the Go backend:
// validate email + today's SumUp purchase code (Go answers with a turn
// token right away — no email is sent), then spin with that token. Go owns
// purchase eligibility, odds, stock and the result. Neither call forwards or
// logs the visitor's IP (only a local throttle key); the purchase code and
// the token are never logged or put in a URL — they travel only in POST
// bodies and the server-action response.

import { headers } from "next/headers";
import { z } from "zod";
import {
  isAcceptableEmail,
  purchaseCodeFromInput,
  requestStateFromResponse,
  spinStateFromResponse,
  type RequestState,
  type SpinState
} from "../lib/tgc-ruleta";
import { createVisitorThrottle, trustedClientIp } from "../lib/visitor-throttle";

const REQUEST_TIMEOUT_MS = 8000;

// Same budget as /promo: many people share the fair's WiFi address.
const requestThrottle = createVisitorThrottle({ windowMs: 60 * 1000, max: 20, maxKeys: 5000 });
const spinThrottle = createVisitorThrottle({ windowMs: 60 * 1000, max: 30, maxKeys: 5000 });

const emailSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254).refine(isAcceptableEmail),
  company: z.string().max(0).optional().or(z.literal(""))
});
const tokenSchema = z.string().trim().regex(/^[A-Za-z0-9._~-]{8,512}$/);

function resolveBaseUrl(): string {
  const explicit =
    process.env.INTERNAL_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit;
  return process.env.DERIVA_BACKEND_PROXY_URL ?? "http://localhost:8080";
}

async function gate(throttle: ReturnType<typeof createVisitorThrottle>) {
  const h = await headers();
  const ip = trustedClientIp((name) => h.get(name));
  return ip ? throttle.hit(ip) : ({ ok: true } as const);
}

async function post(path: string, body: unknown): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(new URL(path, resolveBaseUrl()), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function requestRuletaLink(
  _prev: RequestState,
  formData: FormData
): Promise<RequestState> {
  const rawEmail = formData.get("email");
  const company = formData.get("company") ?? "";
  // Honeypot filled: answer like a generic failure, never with a turn.
  if (typeof company === "string" && company.length > 0) return { status: "purchase" };
  const parsed = emailSchema.safeParse({ email: rawEmail, company });
  if (!parsed.success) return { status: "invalid" };
  const transactionCode = purchaseCodeFromInput(formData.get("transaction_code"));
  if (!transactionCode) return { status: "badcode" };

  const g = await gate(requestThrottle);
  if (!g.ok) return { status: "throttled", retryAfter: g.retryAfter };

  try {
    const res = await post("/public/campaigns/tgc/roulette/request", {
      email: parsed.data.email,
      transaction_code: transactionCode
    });
    let body: unknown = null;
    if (res.status === 200) {
      try {
        body = await res.json();
      } catch {
        body = null;
      }
    }
    return requestStateFromResponse(res.status, body, res.headers.get("retry-after"));
  } catch {
    return { status: "error" };
  }
}

export async function spinRuleta(token: string): Promise<SpinState> {
  const parsed = tokenSchema.safeParse(token);
  if (!parsed.success) return { status: "badlink" };

  const g = await gate(spinThrottle);
  if (!g.ok) return { status: "throttled", retryAfter: g.retryAfter };

  try {
    const res = await post("/public/campaigns/tgc/roulette/spin", { token: parsed.data });
    let body: unknown = null;
    if (res.status === 200) {
      try {
        body = await res.json();
      } catch {
        body = null;
      }
    }
    return spinStateFromResponse(res.status, body, res.headers.get("retry-after"));
  } catch {
    return { status: "error" };
  }
}
