// The member's own receipts. Pure rules live here so they can be tested
// without the network. Older receipts may lack the products or the total paid:
// the screen leaves those out, it never works them out from other figures.

export type ReceiptProduct = { name: string; quantity: number; total_clp: number };
export type Receipt = {
  order_id: string;
  purchase_at: string;
  receipt_code: string;
  /** The part of the purchase that earns points. */
  amount_clp: number;
  /** What was paid, tip included. */
  gross_clp?: number | null;
  tips_clp?: number | null;
  /** As first granted, bonus included. */
  points: number;
  bonus_points: number;
  reversed_points: number;
  refunded_clp?: number | null;
  feedback_eligible: boolean;
  products?: ReceiptProduct[] | null;
};
export type ReceiptsPage = { items: Receipt[]; total: number; limit: number; offset: number };

export const RECEIPTS_PAGE = 20;
export const receiptsPath = (offset: number) => `/me/receipts?limit=${RECEIPTS_PAGE}&offset=${offset}`;

/** Where the next page starts, or undefined at the end. An empty page always ends the list. */
export function nextReceiptsOffset(page: ReceiptsPage): number | undefined {
  const count = page.items?.length ?? 0;
  const next = page.offset + count;
  return count > 0 && next < page.total ? next : undefined;
}

/** A purchase added between two pages pushes the last receipt onto the next one. */
export function mergeReceipts(pages: readonly ReceiptsPage[]): Receipt[] {
  const seen = new Map<string, Receipt>();
  for (const page of pages) for (const item of page.items ?? []) if (!seen.has(item.order_id)) seen.set(item.order_id, item);
  return [...seen.values()];
}

export function receiptPoints(receipt: Receipt) {
  return {
    base: receipt.points - receipt.bonus_points,
    bonus: receipt.bonus_points,
    reversed: receipt.reversed_points,
    net: receipt.points - receipt.reversed_points
  };
}

export const hasRefund = (receipt: Receipt) => (receipt.refunded_clp ?? 0) > 0 || receipt.reversed_points > 0;

/** The first two products and how many lines are left, or null without a breakdown. */
export function receiptSummary(receipt: Receipt): { names: string; more: number } | null {
  const products = receipt.products ?? [];
  if (products.length === 0) return null;
  return { names: products.slice(0, 2).map((product) => product.name).join(", "), more: Math.max(0, products.length - 2) };
}
