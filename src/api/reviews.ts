import "server-only";

import { fetchBackend, safeErrorMessage } from "../server/backend-fetch";
import { resolveBackendBaseUrl } from "../server/backend-url";
import type { components } from "./schema";

// Typed client for the public reviews endpoint — `POST /public/reviews`.
//
// BACKEND CONTRACT (source of truth):
//   docs/plans/2026-06-02-review-system-design.md
//   docs/plans/2026-06-02-review-system-implementation-plan.md (Task 5 + Task 6)
//
// The Go backend exposes `POST /public/reviews` with NO auth. It always creates
// the review in `status: "pending"` and runs server-side validation, honeypot,
// timing, throttling, and profanity heuristics. The `source` field is derived
// server-side (`public_web`) — the client must NOT send it. Nothing here is
// displayed publicly without manual moderation.
//
// `submitPublicReview` degrades to a typed `network`/`server` error result when
// the endpoint is unreachable so the UI can show a calm failure state instead of
// throwing.

// ----- Request --------------------------------------------------------------
// One of `menu_item_id`, `item_name`, or `review_context: "place_only"` must be
// present (item context requirement). The backend re-validates this.
export type PublicReviewContext = "place_only";

export type PublicReviewRequest = {
  /** Overall rating, 1–5. Required. */
  rating_overall: number;
  /** Free-text body, 20–1200 chars. Required. */
  review_body: string;
  /** ISO calendar date (YYYY-MM-DD), not in the future. Required. */
  visit_date: string;

  /** Known backend menu item id, when the customer picked from the catalog. */
  menu_item_id?: string;
  /** Free-text item fallback when not in the catalog. */
  item_name?: string;
  /** Set to "place_only" when the feedback is about the place, not an item. */
  review_context?: PublicReviewContext;

  /** Optional display name (trimmed, length-limited server-side). */
  display_name?: string;
  /** Optional contact email (validated when present). */
  contact_email?: string;
  /** Optional contact phone (lightly normalized server-side). */
  contact_phone?: string;
  /** Customer agrees Deriva may reach out about this feedback. Default false. */
  consent_to_contact?: boolean;

  /** Preferred BCP-47-ish language tag for the submission (defaults es-CL). */
  language?: string;
};

// ----- Response -------------------------------------------------------------
// We intentionally type only the display-safe envelope the public client needs.
// Moderation/safety/agent fields exist on the record but are never returned to
// an anonymous caller.
export type PublicReviewStatus = components["schemas"]["ReviewStatus"];

export type PublicReviewResponse = {
  id: string;
  status: PublicReviewStatus;
  created_at?: string;
};

// Discriminated result so callers never have to try/catch the transport.
export type SubmitReviewResult =
  | { ok: true; review: PublicReviewResponse }
  | { ok: false; kind: "validation"; status: number; message?: string }
  | { ok: false; kind: "rate_limited"; status: number; message?: string }
  | { ok: false; kind: "server"; status: number; message?: string }
  | { ok: false; kind: "network"; message?: string };

/**
 * POST a public, anonymous review. Never throws on transport/HTTP failure —
 * returns a typed `SubmitReviewResult` the server action maps to UI copy.
 */
export async function submitPublicReview(
  body: PublicReviewRequest
): Promise<SubmitReviewResult> {
  const url = `${resolveBackendBaseUrl()}/public/reviews`;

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
      const review = (await res.json()) as PublicReviewResponse;
      return { ok: true, review };
    } catch {
      // 2xx with an unreadable body — treat as success; the record was created.
      return { ok: true, review: { id: "", status: "pending" } };
    }
  }

  const message = await safeErrorMessage(res);
  if (res.status === 422 || res.status === 400) {
    return { ok: false, kind: "validation", status: res.status, message };
  }
  if (res.status === 429) {
    return { ok: false, kind: "rate_limited", status: res.status, message };
  }
  return { ok: false, kind: "server", status: res.status, message };
}
