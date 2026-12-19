// Display helpers for the staff redemption card (admin.derivastudio.cl/redemptions).
// Pure, so tests can pin the exact strings staff read at the bar.

const SANTIAGO = "America/Santiago";

/**
 * `19/01/2027 13:00` in Santiago time. The year is always shown: one-month
 * rewards issued in December expire in January, and a bare "19 ene" reads as
 * already past or ambiguous at the bar. Same format as the voucher email.
 */
export function formatRewardDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("es-CL", {
    timeZone: SANTIAGO,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

/** Trading Fest 2026: one free coffee, valid one calendar month from each person's claim. */
export const TGC_CAMPAIGN_ID = "tgc-2026";

type RewardDates = {
  campaign_id?: string;
  valid_from?: string;
  issued_at?: string;
  reward_description?: string;
};

/**
 * When this person's reward started. For tgc-2026 `valid_from` is the event
 * start (the backend's dedup anchor) and each person's month runs from their
 * own `issued_at`. Every other campaign keeps `valid_from`.
 */
export function personalStart(reward: RewardDates): string | undefined {
  if (reward.campaign_id === TGC_CAMPAIGN_ID && reward.issued_at) return reward.issued_at;
  return reward.valid_from;
}

const TGC_WHERE = "Solo en el local · Magnere 1570, Local 105, Providencia";

/**
 * Shop-only line for the staff card — tgc-2026 (the coffee) only, and skipped
 * when the backend's reward_description already names the address. Roulette
 * packs use their own campaign ids (tgc-roulette-2026-12-19 / -20) and are
 * handed over at the cart, so they never get this line.
 */
export function redeemWhere(reward: RewardDates): string | null {
  if (reward.campaign_id !== TGC_CAMPAIGN_ID) return null;
  if (/magnere\s*1570/i.test(reward.reward_description ?? "")) return null;
  return TGC_WHERE;
}
