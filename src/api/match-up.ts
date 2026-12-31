import "server-only";

import { fetchBackend, safeErrorMessage } from "../server/backend-fetch";
import { resolveBackendBaseUrl } from "../server/backend-url";

// Typed client for the public Deriva Match Up campaign endpoint —
//   `POST /public/campaigns/deriva-match-up/submissions`.
//
// CAMPAIGN: a customer brings a receipt ("boleta") from another café and Deriva
// matches the coffee price (floored at 1200 CLP). The backend stores only a
// HASHED RUT — never the raw one — and dedups one submission per normalized RUT.
//
// BACKEND CONTRACT (source of truth):
//   POST /public/campaigns/deriva-match-up/submissions  (public, no auth)
//   Request:  { rut, competitor_place, coffee_name, competitor_price_clp }
//   Response: { id, campaign_id, competitor_place, coffee_name,
//               competitor_price_clp, matched_price_clp, submitted_at }
//   200/201 → accepted; matched_price_clp = max(competitor_price_clp, 1200)
//   400     → validation error
//   409     → duplicate normalized RUT (already used this campaign)
//   410     → campaign expired (valid until 2026-06-30)
//
// Like `src/api/reviews.ts`, this never throws on transport/HTTP failure — it
// returns a typed discriminated result the server action maps to calm UI copy.
// The raw RUT travels only inside the request body and is never logged here.

// ----- Request --------------------------------------------------------------
export type MatchUpRequest = {
  /** Chilean RUT, normalized to the documented form, e.g. "12.345.678-5". */
  rut: string;
  /** Where the customer usually buys their coffee. Required. */
  competitor_place: string;
  /** Which coffee they bought there. Required. */
  coffee_name: string;
  /** Price paid at the other café, in whole CLP. Required, > 0. */
  competitor_price_clp: number;
};

// ----- Response -------------------------------------------------------------
// We type the display-safe envelope. `matched_price_clp` is authoritative —
// the floor logic lives on the backend; the UI shows exactly what it returns.
export type MatchUpResponse = {
  id: string;
  campaign_id: string;
  competitor_place: string;
  coffee_name: string;
  competitor_price_clp: number;
  matched_price_clp: number;
  submitted_at: string;
};

// Discriminated result so callers never have to try/catch the transport, and
// so the campaign's distinct 409/410 states get first-class handling.
export type SubmitMatchUpResult =
  | { ok: true; submission: MatchUpResponse }
  | { ok: false; kind: "duplicate"; status: number; message?: string }
  | { ok: false; kind: "expired"; status: number; message?: string }
  | { ok: false; kind: "validation"; status: number; message?: string }
  | { ok: false; kind: "rate_limited"; status: number; message?: string }
  | { ok: false; kind: "server"; status: number; message?: string }
  | { ok: false; kind: "network"; message?: string };

/**
 * POST a Match Up submission. Never throws on transport/HTTP failure — returns
 * a typed `SubmitMatchUpResult` the server action maps to UI copy. Logs nothing
 * about the RUT.
 */
export async function submitMatchUp(
  body: MatchUpRequest
): Promise<SubmitMatchUpResult> {
  const url = `${resolveBackendBaseUrl()}/public/campaigns/deriva-match-up/submissions`;

  let res: Response;
  try {
    res = await fetchBackend(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body)
    });
  } catch (error) {
    return {
      ok: false,
      kind: "network",
      message: error instanceof Error ? error.message : "network error"
    };
  }

  if (res.ok) {
    try {
      const submission = (await res.json()) as MatchUpResponse;
      return { ok: true, submission };
    } catch {
      // 2xx with an unreadable body shouldn't happen for this contract (we need
      // matched_price_clp to render). Treat it as a server-side problem.
      return { ok: false, kind: "server", status: res.status, message: undefined };
    }
  }

  const message = await safeErrorMessage(res);
  switch (res.status) {
    case 409:
      return { ok: false, kind: "duplicate", status: res.status, message };
    case 410:
      return { ok: false, kind: "expired", status: res.status, message };
    case 400:
    case 422:
      return { ok: false, kind: "validation", status: res.status, message };
    case 429:
      return { ok: false, kind: "rate_limited", status: res.status, message };
    default:
      return { ok: false, kind: "server", status: res.status, message };
  }
}
