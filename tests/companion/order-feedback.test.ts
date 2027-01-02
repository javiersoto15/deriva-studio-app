import assert from "node:assert/strict";
import test from "node:test";
import { feedbackCopy, purchaseAmount, purchaseWhen, type FeedbackCopy } from "../../src/companion/feedback-copy";
import {
  feedbackFailure,
  isStoredOrderFeedback,
  loadEligibleOrders,
  ORDER_COMMENT_MAX,
  orderFeedbackBody,
  pickSubject,
  type EligibleOrder,
  type EligibleOrdersPage
} from "../../src/companion/order-feedback";

const order = (n: number): EligibleOrder => ({ order_id: `ord_${n}`, purchase_at: "2026-12-31T18:54:00Z", amount_clp: 11890 + n });
const items = [order(0), order(1), order(2)];

test("the rating is required and the comment is optional, trimmed and capped", () => {
  assert.deepEqual(orderFeedbackBody(4, "  muy rico \n"), { body: { rating: 4, comment: "muy rico" } });
  assert.deepEqual(orderFeedbackBody(5, "   "), { body: { rating: 5 } });
  assert.deepEqual(orderFeedbackBody(1, ""), { body: { rating: 1 } });
  for (const rating of [0, 6, 2.5, Number.NaN]) assert.deepEqual(orderFeedbackBody(rating, "x"), { error: "rating" });
  assert.ok("body" in orderFeedbackBody(3, ` ${"a".repeat(ORDER_COMMENT_MAX)} `));
  assert.deepEqual(orderFeedbackBody(3, "a".repeat(ORDER_COMMENT_MAX + 1)), { error: "too_long" });
});

test("?order selects that purchase only while it can still be rated", () => {
  assert.deepEqual(pickSubject({ wanted: "ord_1", choice: null, items, failed: false }), { subject: { kind: "order", order: items[1] }, notice: null });
  assert.deepEqual(pickSubject({ wanted: "ord_9", choice: null, items, failed: false }), { subject: { kind: "general" }, notice: "not_eligible" });
  assert.deepEqual(pickSubject({ wanted: "ord_1", choice: null, items: [], failed: true }), { subject: { kind: "general" }, notice: "load_failed" });
});

test("without ?order the general review shows, and only a failed list adds a notice", () => {
  for (const list of [items, []]) {
    assert.deepEqual(pickSubject({ choice: null, items: list, failed: false }), { subject: { kind: "general" }, notice: null });
  }
  assert.deepEqual(pickSubject({ choice: null, items: [], failed: true }), { subject: { kind: "general" }, notice: "load_failed" });
});

test("the member's own pick wins over the link and clears the notice", () => {
  assert.deepEqual(pickSubject({ wanted: "ord_1", choice: "general", items, failed: false }), { subject: { kind: "general" }, notice: null });
  assert.deepEqual(pickSubject({ wanted: "ord_1", choice: "ord_2", items, failed: false }).subject, { kind: "order", order: items[2] });
  assert.deepEqual(pickSubject({ wanted: "ord_9", choice: "ord_0", items, failed: false }), { subject: { kind: "order", order: items[0] }, notice: null });
  // A pick that is no longer in the list falls back to the general review, not to another purchase.
  assert.deepEqual(pickSubject({ wanted: "ord_1", choice: "ord_gone", items, failed: false }), { subject: { kind: "general" }, notice: null });
});

test("errors map from fetchJson's text: 404 not available, 409 already sent", () => {
  assert.equal(feedbackFailure(new Error("POST /me/orders/ord_1/feedback failed: 404")), "unavailable");
  assert.equal(feedbackFailure(new Error("POST /me/orders/ord_1/feedback failed: 409")), "already_sent");
  assert.equal(feedbackFailure(new Error("POST /me/orders/ord_1/feedback failed: 500")), "failed");
  assert.equal(feedbackFailure(new Error("POST /me/orders/404/feedback failed: 400")), "failed");
  assert.equal(feedbackFailure(new TypeError("Failed to fetch")), "failed");
  assert.equal(feedbackFailure("failed: 409"), "failed");
});

test("the confirmed state needs feedback the server stored for this purchase", () => {
  const feedback = { order_id: "ord_1", rating: 4, comment: null, created_at: "2027-01-01T10:00:00Z" };
  assert.equal(isStoredOrderFeedback({ feedback }, "ord_1"), true);
  assert.equal(isStoredOrderFeedback({ feedback }, "ord_2"), false);
  assert.equal(isStoredOrderFeedback({ feedback: { ...feedback, rating: 0 } }, "ord_1"), false);
  assert.equal(isStoredOrderFeedback({ feedback: { ...feedback, created_at: "" } }, "ord_1"), false);
  for (const value of [undefined, null, {}, { feedback: null }, feedback]) assert.equal(isStoredOrderFeedback(value, "ord_1"), false);
});

test("the list reads one page, and more only to find the purchase in the link", async () => {
  const all = Array.from({ length: 120 }, (_, n) => order(n));
  const calls: string[] = [];
  const get = async (path: string): Promise<EligibleOrdersPage> => {
    calls.push(path);
    const offset = Number(new URL(path, "http://x").searchParams.get("offset"));
    return { items: all.slice(offset, offset + 50), total: all.length, limit: 50, offset };
  };
  assert.equal((await loadEligibleOrders(get)).length, 50);
  assert.deepEqual(calls, ["/me/orders/feedback-eligible?limit=50&offset=0"]);
  calls.length = 0;
  assert.equal((await loadEligibleOrders(get, "ord_3")).length, 50);
  assert.equal(calls.length, 1);
  calls.length = 0;
  assert.equal((await loadEligibleOrders(get, "ord_101")).some((found) => found.order_id === "ord_101"), true);
  assert.equal(calls.length, 3);
  calls.length = 0;
  assert.equal((await loadEligibleOrders(get, "ord_missing")).length, 120);
  assert.equal(calls.length, 3);
  await assert.rejects(loadEligibleOrders(async () => { throw new Error("GET /me/orders/feedback-eligible failed: 500"); }));
});

test("member copy is complete in the three languages and never promises points or publication", () => {
  const es = feedbackCopy("es-CL");
  assert.equal(feedbackCopy("es"), es);
  assert.equal(feedbackCopy("xx"), es);
  assert.notEqual(feedbackCopy("en"), es);
  assert.equal(feedbackCopy("pt"), feedbackCopy("pt-BR"));
  const flat = (copy: FeedbackCopy) => Object.entries(copy).map(([key, value]) => [key, typeof value === "function" ? (value as (n: never) => string)(2 as never) : value] as const);
  for (const locale of ["en", "pt-BR"]) {
    const other = flat(feedbackCopy(locale));
    assert.deepEqual(other.map(([key]) => key), flat(es).map(([key]) => key));
    for (const [key, value] of other) assert.ok(value.trim().length > 0, `${locale}.${key}`);
  }
  for (const locale of ["es", "en", "pt-BR"]) {
    const copy = feedbackCopy(locale);
    const sent = [copy.sentEyebrow, copy.sentTitle, copy.privateNote, copy.submitOrder, copy.purchaseSub].join(" ");
    assert.doesNotMatch(sent, /punto|point|ponto/i);
    assert.match(copy.privateNote, /No se publica|not published|Não é publicada/);
  }
  assert.equal(purchaseAmount(11890), "$11.890");
  assert.match(purchaseWhen("2026-12-31T18:54:00Z", "es-CL"), /31.*dic.*15:54/);
  assert.match(purchaseWhen("2026-12-31T18:54:00Z", "en"), /31 Dec.*15:54/);
});
