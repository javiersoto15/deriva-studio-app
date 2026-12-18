// Trading Fest (TGC) free-coffee promo — shared facts + the pure mapping from
// the Go claim endpoint's HTTP status to a UI state. Kept free of server-only
// imports so tests and the client form can both use it.
//
// BACKEND CONTRACT (owned by 13_companion_backend):
//   POST /public/campaigns/tgc/claim   JSON { email: string }
//   202 { status: "accepted" }  — also for duplicates (no enumeration)
//   400 invalid email · 410 campaign closed · 429 throttled
//   503 unavailable (retry after ~30 s)
// The backend owns dedup, the one-month expiry and the delivery email.

/** The only `evento` value printed on the flyer QR. */
export const TGC_EVENTO = "tgc";

export const TGC_SHOP = {
  street: "Magnere 1570, Local 105",
  commune: "Providencia",
  hours: "Lun–Vie 08:00–21:00 · Sáb 10:00–21:00 · Dom cerrado"
} as const;

/**
 * Sign-up window (Santiago), for copy only — the backend enforces it and
 * answers 410 both before it opens and after it closes, so the UI never says
 * which side of the window the visitor is on.
 */
export const TGC_WINDOW_LABEL =
  "del sábado 19 de diciembre a las 11:00 al domingo 20 a las 20:00";

/** One line per condition, shown on the landing and repeated in the email. */
export const TGC_TERMS = [
  "Un café gratis por correo.",
  `Se canjea solo en el local: ${TGC_SHOP.street}, ${TGC_SHOP.commune}.`,
  "Un solo uso.",
  "Válido por un mes calendario desde que te inscribes."
] as const;

export const DEFAULT_RETRY_AFTER_S = { throttled: 60, unavailable: 30 } as const;

export type ClaimState =
  | { status: "idle" }
  | { status: "accepted"; email: string }
  | { status: "invalid" }
  | { status: "closed" }
  | { status: "throttled"; retryAfter: number }
  | { status: "unavailable"; retryAfter: number }
  | { status: "error" };

/** Parses a Retry-After header (delta-seconds form only), clamped to 5–300 s. */
export function parseRetryAfter(header: string | null, fallback: number): number {
  if (!header) return fallback;
  const n = Number.parseInt(header.trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.max(n, 5), 300);
}

/** Maps the claim endpoint's HTTP status to a UI state. */
export function claimStateFromStatus(
  status: number,
  email: string,
  retryAfterHeader: string | null = null
): ClaimState {
  switch (status) {
    case 200:
    case 201:
    case 202:
      return { status: "accepted", email };
    case 400:
    case 422:
      return { status: "invalid" };
    case 410:
      return { status: "closed" };
    case 429:
      return {
        status: "throttled",
        retryAfter: parseRetryAfter(retryAfterHeader, DEFAULT_RETRY_AFTER_S.throttled)
      };
    case 503:
      return {
        status: "unavailable",
        retryAfter: parseRetryAfter(retryAfterHeader, DEFAULT_RETRY_AFTER_S.unavailable)
      };
    default:
      return { status: "error" };
  }
}
