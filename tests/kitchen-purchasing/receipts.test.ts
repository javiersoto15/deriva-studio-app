import assert from "node:assert/strict";
import test from "node:test";
import {
  compareDelivery,
  receiptErrorCopy,
  receiptProgress,
  receiptUnitCost,
} from "../../src/kitchen-purchasing/receipts";
import {
  approvalLedger,
  buildInvoiceReview,
  confirmability,
  lineDraft,
  lineIssues,
  linkLine,
  receiptMode,
  type HeaderDraft,
  type LineDraft,
} from "../../src/kitchen-purchasing/invoice";
import type { InvoiceLine, ReceiptLine } from "../../src/kitchen-purchasing/types";

const rl = (status: ReceiptLine["status"], over: Partial<ReceiptLine> = {}): ReceiptLine => ({
  id: "11111111-1111-4111-8111-111111111111",
  stock_item_id: "palta",
  stock_unit: "un",
  quantity: "20",
  movement_id: "m1",
  stock_action: "add",
  status,
  ...over,
});

test("receipt progress counts linked + costed; only all-costed is Costeada", () => {
  assert.equal(receiptProgress({ lines: [rl("pending"), rl("pending")] }).label, "Por vincular");
  const partial = receiptProgress({ lines: [rl("linked"), rl("costed"), rl("pending"), rl("pending")] });
  assert.equal(partial.label, "2 de 4 vinculadas");
  assert.equal(partial.tone, "attention");
  assert.equal(receiptProgress({ lines: [rl("linked"), rl("costed")] }).label, "Vinculada");
  assert.equal(receiptProgress({ lines: [rl("costed"), rl("costed")] }).label, "Costeada");
});

test("compareDelivery: comparable measures compare exactly; kg vs un needs explicit confirmation", () => {
  assert.deepEqual(compareDelivery("6.78", "kg", "20", "un"), { comparable: false });
  assert.deepEqual(compareDelivery("10", "kg", "10000", "g"), { comparable: true, equal: true });
  assert.deepEqual(compareDelivery("1.5", "L", "1500", "ml"), { comparable: true, equal: true });
  assert.deepEqual(compareDelivery("10", "KG", "8", "kg"), { comparable: true, equal: false, difference: "-2" });
  assert.deepEqual(compareDelivery("3", "Kilos", "3.25", "kg"), { comparable: true, equal: false, difference: "0.25" });
  assert.equal(compareDelivery("", "kg", "1", "kg"), null);
});

test("unit cost is per received stock unit for this receipt only", () => {
  assert.equal(receiptUnitCost(33832, "20"), "1691.6");
  assert.equal(receiptUnitCost(6450, "5"), "1290");
  assert.equal(receiptUnitCost(1000, "3"), "333.33");
  assert.equal(receiptUnitCost(1000, "0"), null);
});

test("every coordinator-listed problem code has Spanish copy", () => {
  for (const code of [
    "duplicate_receipt_reference", "stock_revision_changed", "possible_existing_receipt", "receipt_count_overlap",
    "physical_count_required", "invalid_physical_count", "movement_already_linked", "receipt_movement_mismatch",
    "stock_movement_not_found", "receipt_link_required", "receipt_supplier_mismatch", "receipt_line_required",
    "receipt_line_already_linked", "receipt_quantity_mismatch", "delivery_confirmation_required",
    "billed_quantity_mismatch", "idempotency_mismatch",
  ])
    assert.ok(receiptErrorCopy(code), code);
});

const extracted = { number: 1, description: "Palta Hass granel", quantity: "6.78", unit: "kg", amount_clp: 33832 } as NonNullable<
  InvoiceLine["extracted"]
>;
const base = (): LineDraft =>
  lineDraft({ number: 1, extracted, suggested_mapping: { stock_item_id: "palta", stock_unit: "un", conversion: "3", revision: 2 } } as InvoiceLine);

test("linking a line keeps the billed decimal as written and drops every stock field", () => {
  const linked = linkLine({ ...base(), stock_action: "add", movement_id: "x", stock_revision: 3 }, rl("pending"), extracted);
  assert.equal(linked.billed_quantity, "6.78");
  assert.equal(linked.purchase_unit, "kg");
  assert.equal(linked.decision, "confirm");
  assert.equal(linked.delivery_confirmed, false);
  const payload = buildInvoiceReview(4, { verified: [] } as unknown as HeaderDraft, [linked]).lines[0];
  assert.equal(payload.receipt_line_id, rl("pending").id);
  assert.equal(payload.billed_quantity, "6.78");
  assert.equal(payload.delivery_confirmed, false);
  for (const k of ["conversion", "stock_action", "movement_id", "stock_revision", "invoiced_quantity", "received_quantity", "received_at", "save_mapping", "mapping_revision"])
    assert.ok(!(k in payload), k);
});

test("unlinked lines never send receipt fields; excluded lines carry no link", () => {
  const plain = { ...base(), decision: "confirm" as const, billed_quantity: "1", delivery_confirmed: true };
  const p = buildInvoiceReview(1, { verified: [] } as unknown as HeaderDraft, [plain]).lines[0];
  assert.ok(!("billed_quantity" in p) && !("delivery_confirmed" in p));
  const ex = { ...linkLine(base(), rl("pending"), extracted), decision: "exclude" as const, evidence: "flete" };
  const e = buildInvoiceReview(1, { verified: [] } as unknown as HeaderDraft, [ex]).lines[0];
  assert.ok(!("receipt_line_id" in e));
});

test("receipt mode: unlinked included lines must be linked; billed change needs modify + evidence", () => {
  const linked = linkLine(base(), rl("pending"), extracted);
  const other = { ...base(), number: 2, decision: "confirm" as const };
  assert.ok(receiptMode([linked, other]));
  assert.deepEqual(lineIssues(other, extracted, false, true).map((i) => i.field), ["receipt_line_id"]);
  assert.deepEqual(lineIssues(linked, extracted, true, true), []);
  const changed = { ...linked, billed_quantity: "7" };
  assert.equal(lineIssues(changed, extracted, false, true)[0].field, "evidence");
  assert.deepEqual(lineIssues({ ...changed, decision: "modify", evidence: "Pesado en recepción" }, extracted, false, true), []);
});

test("confirmability blocks comparable mismatches, allows kg-vs-units", () => {
  assert.equal(confirmability({ billed_quantity: "6.78", purchase_unit: "kg" }, rl("pending")).allowed, true);
  const onion = rl("pending", { stock_unit: "kg", quantity: "8" });
  assert.equal(confirmability({ billed_quantity: "10", purchase_unit: "kg" }, onion).allowed, false);
});

test("approval ledger states that linked lines never move stock, even with sync on", () => {
  const confirmed = { ...linkLine(base(), rl("pending"), extracted), delivery_confirmed: true };
  const [row] = approvalLedger([confirmed], true);
  assert.match(row.text, /no mueve stock/);
  assert.match(row.text, /1691,6/);
  const [pending] = approvalLedger([linkLine(base(), rl("pending"), extracted)], true);
  assert.match(pending.text, /bloquea/);
});
