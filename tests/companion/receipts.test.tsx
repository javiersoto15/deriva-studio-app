import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { ReceiptDetail, ReceiptList } from "../../app/(companion)/actividad/_components/Receipts";
import { hasRefund, mergeReceipts, nextReceiptsOffset, receiptPoints, receiptSummary, type Receipt } from "../../src/companion/receipts";

const receipt = (over: Partial<Receipt> = {}): Receipt => ({
  order_id: "ord_1", purchase_at: "2026-12-31T18:54:00Z", receipt_code: "TXAB12CD34", amount_clp: 11800, gross_clp: 12980, tips_clp: 1180,
  points: 118, bonus_points: 0, reversed_points: 0, feedback_eligible: true,
  products: [{ name: "Cappuccino", quantity: 2, total_clp: 6400 }, { name: "Tostada con palta", quantity: 1, total_clp: 5400 }], ...over
});
const page = (items: Receipt[], offset: number, total: number) => ({ items, offset, total, limit: 20 });
const draw = (node: ReturnType<typeof createElement>, locale = "es") => renderToStaticMarkup(createElement(NextIntlClientProvider, {
  locale, messages: JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, "utf8")), children: node
}));

test("paging stops at the total, and on an empty page", () => {
  assert.equal(nextReceiptsOffset(page([receipt(), receipt()], 0, 3)), 2);
  assert.equal(nextReceiptsOffset(page([receipt()], 2, 3)), undefined);
  assert.equal(nextReceiptsOffset(page([], 20, 40)), undefined);
});

test("a receipt pushed onto the next page is listed once, in order", () => {
  const [a, b, c] = ["a", "b", "c"].map((order_id) => receipt({ order_id }));
  assert.deepEqual(mergeReceipts([page([a, b], 0, 3), page([b, c], 2, 4)]).map((item) => item.order_id), ["a", "b", "c"]);
});

test("points are split into purchase, bonus and refund, and add up", () => {
  assert.deepEqual(receiptPoints(receipt({ points: 168, bonus_points: 50, reversed_points: 40 })), { base: 118, bonus: 50, reversed: 40, net: 128 });
  assert.equal(hasRefund(receipt()), false);
  assert.equal(hasRefund(receipt({ refunded_clp: 3200 })), true);
});

test("a row names two products and counts the rest", () => {
  const products = ["A", "B", "C", "D"].map((name) => ({ name, quantity: 1, total_clp: 1 }));
  assert.deepEqual(receiptSummary(receipt({ products })), { names: "A, B", more: 2 });
  assert.equal(receiptSummary(receipt({ products: undefined })), null);
});

test("receipts are grouped by the month in Santiago", () => {
  // 01:30 UTC on 1 January is still 31 December in Santiago.
  const html = draw(createElement(ReceiptList, { receipts: [receipt({ purchase_at: "2027-01-01T01:30:00Z" }), receipt({ order_id: "ord_2" })], onOpen: () => {} }));
  assert.equal(html.split("<h2").length - 1, 1);
  assert.match(html, /Diciembre de 2026/);
  assert.match(html, /118 puntos/);
  assert.match(html, /\$12\.980/);
});

test("the detail shows what was paid, the tip and the amount that earns points", () => {
  const html = draw(createElement(ReceiptDetail, { receipt: receipt() }));
  for (const text of ["2 × ", "Cappuccino", "Propina", "$1.180", "Total pagado", "$12.980", "Monto que suma puntos", "$11.800", "TXAB12CD34"]) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Devuelto|adicionales|ord_1/);
});

test("an older receipt says what is missing and never calls the eligible amount a total", () => {
  const html = draw(createElement(ReceiptDetail, { receipt: receipt({ gross_clp: undefined, tips_clp: undefined, products: undefined }) }));
  assert.match(html, /No tenemos el detalle de productos/);
  assert.match(html, /Monto que suma puntos/);
  assert.doesNotMatch(html, /Total pagado|Propina/);
});

test("a refund shows the money and the points taken back, in every language", () => {
  const refunded = receipt({ refunded_clp: 3200, points: 168, bonus_points: 50, reversed_points: 32 });
  for (const [locale, word] of [["es", "Devuelto"], ["en", "Refunded"], ["pt-BR", "Reembolsado"]]) {
    const html = draw(createElement(ReceiptDetail, { receipt: refunded }), locale);
    for (const text of [word, "−$3.200", "+118", "+50", "−32", "136"]) assert.ok(html.includes(text), `${locale} ${text}`);
  }
});
