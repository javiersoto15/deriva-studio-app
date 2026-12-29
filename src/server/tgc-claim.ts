"use server";

// /promo?evento=tgc — claim one free coffee. Email only, no marketing opt-in:
// this is a transactional request, so no audience/contact is created here.
// The Go backend stores the claim, dedups per email and sends the voucher.

import { headers } from "next/headers";
import { z } from "zod";
import { claimStateFromStatus, type ClaimState } from "../lib/tgc-promo";
import { createVisitorThrottle, trustedClientIp } from "../lib/visitor-throttle";
import { fetchBackend } from "./backend-fetch";
import { resolveBackendBaseUrl } from "./backend-url";

// Cloud Run only sees Vercel's egress address, so the per-visitor limit lives
// here. Generous on purpose: the flyer is scanned at a fair where many people
// share one event WiFi address. 20 claims per address per minute (a short
// window keeps the retry countdown honest), at most 5000 tracked addresses.
const visitorThrottle = createVisitorThrottle({
  windowMs: 60 * 1000,
  max: 20,
  maxKeys: 5000
});

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  // Honeypot — hidden from people; bots fill it.
  company: z.string().max(0).optional().or(z.literal(""))
});

export async function claimTgcCoffee(
  _prev: ClaimState,
  formData: FormData
): Promise<ClaimState> {
  const rawEmail = formData.get("email");
  const company = formData.get("company") ?? "";
  if (typeof company === "string" && company.length > 0) {
    // Bot: answer like a success, call nothing.
    return { status: "accepted", email: typeof rawEmail === "string" ? rawEmail.trim() : "" };
  }
  const parsed = schema.safeParse({ email: rawEmail, company });
  if (!parsed.success) return { status: "invalid" };
  const { email } = parsed.data;

  // Throttle key only — the address is never forwarded to the API or logged.
  const h = await headers();
  const ip = trustedClientIp((name) => h.get(name));
  if (ip) {
    const gate = visitorThrottle.hit(ip);
    if (!gate.ok) return { status: "throttled", retryAfter: gate.retryAfter };
  }

  try {
    const res = await fetchBackend(new URL("/public/campaigns/tgc/claim", resolveBackendBaseUrl()), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ email })
    });
    return claimStateFromStatus(res.status, email, res.headers.get("retry-after"));
  } catch {
    return { status: "error" };
  }
}
