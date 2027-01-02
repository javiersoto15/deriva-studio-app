// Purchase feedback: private to the team, one per approved purchase, comment
// optional. Pure rules live here so they can be tested without the network.

export type EligibleOrder = { order_id: string; purchase_at: string; amount_clp: number };
export type EligibleOrdersPage = { items: EligibleOrder[]; total: number; limit: number; offset: number };
export type OrderFeedback = { order_id: string; rating: number; comment?: string | null; created_at: string };
export type OrderFeedbackBody = { rating: number; comment?: string };

export const ORDER_COMMENT_MAX = 1000;
const PAGE = 50;
const MAX_PAGES = 4;

/** The rating is required; the comment is optional and left out when blank. */
export function orderFeedbackBody(rating: number, comment: string): { body: OrderFeedbackBody } | { error: "rating" | "too_long" } {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { error: "rating" };
  const trimmed = comment.trim();
  if (trimmed.length > ORDER_COMMENT_MAX) return { error: "too_long" };
  return { body: trimmed ? { rating, comment: trimmed } : { rating } };
}

/** The screen may say "sent" only for feedback the server stored for this purchase. */
export function isStoredOrderFeedback(value: unknown, orderId: string): value is { feedback: OrderFeedback } {
  const feedback = (value as { feedback?: Partial<OrderFeedback> } | null | undefined)?.feedback;
  if (!feedback || typeof feedback !== "object") return false;
  const rating = feedback.rating;
  return feedback.order_id === orderId && typeof rating === "number" && Number.isInteger(rating) && rating >= 1 && rating <= 5 && typeof feedback.created_at === "string" && feedback.created_at.length > 0;
}

export type FeedbackFailure = "unavailable" | "already_sent" | "failed";

/** fetchJson reports a failure as text ending in "failed: <status>". */
export function feedbackFailure(error: unknown): FeedbackFailure {
  const status = error instanceof Error ? /failed: (\d{3})$/.exec(error.message)?.[1] : undefined;
  if (status === "404") return "unavailable";
  if (status === "409") return "already_sent";
  return "failed";
}

export type Subject = { kind: "order"; order: EligibleOrder } | { kind: "general" };
export type SubjectNotice = "not_eligible" | "load_failed" | null;

/**
 * What the form is about. The member's own pick wins; otherwise the purchase in
 * the link when it can still be rated; otherwise the general review, which must
 * stay reachable when the purchase list is empty or failed to load.
 */
export function pickSubject({ wanted, choice, items, failed }: {
  wanted?: string;
  choice: string | null;
  items: EligibleOrder[];
  failed: boolean;
}): { subject: Subject; notice: SubjectNotice } {
  const find = (id: string | undefined) => (id ? items.find((order) => order.order_id === id) : undefined);
  const chosen = choice === "general" ? undefined : find(choice ?? undefined);
  if (chosen) return { subject: { kind: "order", order: chosen }, notice: null };
  if (choice !== null) return { subject: { kind: "general" }, notice: null };
  const linked = find(wanted);
  if (linked) return { subject: { kind: "order", order: linked }, notice: null };
  return { subject: { kind: "general" }, notice: failed ? "load_failed" : wanted ? "not_eligible" : null };
}

/**
 * Loads the purchases that can still be rated. Reads one page, and keeps going
 * only while the purchase named in the link has not turned up.
 */
export async function loadEligibleOrders(get: (path: string) => Promise<EligibleOrdersPage>, wanted?: string): Promise<EligibleOrder[]> {
  const items: EligibleOrder[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result = await get(`/me/orders/feedback-eligible?limit=${PAGE}&offset=${page * PAGE}`);
    const batch = Array.isArray(result?.items) ? result.items : [];
    items.push(...batch);
    const found = !wanted || items.some((order) => order.order_id === wanted);
    if (found || batch.length === 0 || items.length >= (result?.total ?? 0)) break;
  }
  return items;
}
