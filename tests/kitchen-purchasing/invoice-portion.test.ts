import assert from "node:assert/strict";
import test from "node:test";
import {
  approvalLedger,
  approvalRequestId,
  buildInvoiceReview,
  forgetApprovalRequest,
  lineDraft,
  lineIssues,
  multiplyDecimal,
  reconcile,
  sameQuantity,
  type HeaderDraft,
  type LineDraft,
} from "../../src/kitchen-purchasing/invoice";
import { portionInput, portionIssues } from "../../src/kitchen-purchasing/portion";
import { errorMessage, stateChip } from "../../src/kitchen-purchasing/copy";
import { PurchasingRequestError } from "../../src/kitchen-purchasing/client";
import type { Ingredient, InvoiceLine } from "../../src/kitchen-purchasing/types";

const ready = (over: Partial<LineDraft> = {}): LineDraft => ({
  number: 1,
  description: "Harina 25 kg",
  amount_clp: 20000,
  cost_clp: 20000,
  exempt: false,
  stock_item_id: "harina",
  stock_unit: "kg",
  conversion: "25",
  invoiced_quantity: "25",
  received_quantity: "25",
  cost_basis: "net",
  decision: "confirm",
  conversionMode: "fixed",
  verified: true,
  added: false,
  ...over,
});

test("exact decimal conversion: no float drift, rejects sub-milli results", () => {
  assert.equal(multiplyDecimal("3", "0.1"), "0.3");
  assert.equal(multiplyDecimal("12", "2.5"), "30");
  assert.equal(multiplyDecimal("0.333", "0.5"), null);
  assert.equal(multiplyDecimal("abc", "1"), null);
  assert.ok(sameQuantity("2.50", "2.5"));
  assert.ok(!sameQuantity("", "0"));
});

test("an unreviewed extracted line never pre-fills received quantity or a decision", () => {
  const line = {
    number: 3,
    extracted: { number: 3, description: "Leche 1L x12", quantity: "2", amount_clp: 18000, exempt: false, uncertain_fields: ["quantity"] },
    suggested_mapping: { stock_item_id: "leche", stock_unit: "l", conversion: "12", revision: 4 },
  } as unknown as InvoiceLine;
  const d = lineDraft(line);
  assert.equal(d.decision, null);
  assert.equal(d.received_quantity, "");
  assert.equal(d.invoiced_quantity, "24");
  assert.equal(d.verified, false);
  assert.equal(d.mapping_revision, 4);
});

test("validation mirror: decision first, received required, differences need a note", () => {
  assert.equal(lineIssues(ready({ decision: null }), undefined, false)[0].field, "decision");
  assert.deepEqual(lineIssues(ready(), undefined, false), []);
  assert.ok(lineIssues(ready({ received_quantity: "" }), undefined, false).some((i) => i.field === "received_quantity"));
  assert.deepEqual(lineIssues(ready({ received_quantity: "0", evidence: "No llegó" }), undefined, false), []);
  assert.ok(lineIssues(ready({ received_quantity: "20" }), undefined, false).some((i) => i.field === "evidence"));
  assert.ok(lineIssues(ready({ cost_clp: 19000 }), undefined, false).some((i) => i.message.includes("costo")));
  assert.ok(lineIssues(ready({ decision: "exclude", evidence: "" }), undefined, false).some((i) => i.field === "evidence"));
});

test("stock sync on: received > 0 needs action, time, and a fresh stock revision", () => {
  const fields = lineIssues(ready(), undefined, true).map((i) => i.field);
  assert.deepEqual(fields.sort(), ["received_at", "stock_action", "stock_revision"]);
  const linked = lineIssues(ready({ stock_action: "link_existing", received_at: "2026-12-07T10:00:00Z", stock_revision: 3 }), undefined, true);
  assert.equal(linked[0].field, "movement_id");
  assert.deepEqual(lineIssues(ready({ received_quantity: "0", evidence: "x" }), undefined, true), [], "nothing received → no stock fields");
});

test("review payload: excluded lines stripped, measured drops conversion, received 0 kept", () => {
  const header = { supplier_rut: "76.000.000-0", net_clp: 20000, iva_clp: 3800, exempt_clp: 0, total_clp: 23800, verified: ["folio"] } as unknown as HeaderDraft;
  const body = buildInvoiceReview(7, header, [
    ready({ number: 1, decision: "exclude", evidence: "Flete", stock_item_id: "harina" }),
    ready({ number: 2, conversionMode: "measured", received_quantity: "0", evidence: "No llegó", stock_action: undefined }),
  ]);
  assert.equal(body.expected_revision, 7);
  assert.ok(!("verified" in body.header));
  assert.equal(body.lines[0].stock_item_id, undefined);
  assert.equal(body.lines[0].evidence, "Flete");
  assert.equal(body.lines[1].conversion, undefined);
  assert.equal(body.lines[1].received_quantity, "0");
});

test("reconciliation reports each gap separately", () => {
  const header = { net_clp: 20000, iva_clp: 3800, exempt_clp: 500, total_clp: 24300 } as unknown as HeaderDraft;
  const r = reconcile(header, [ready(), ready({ number: 2, amount_clp: 400, exempt: true })]);
  assert.equal(r.netGap, 0);
  assert.equal(r.exemptGap, 100);
  assert.equal(r.balanced, false);
});

test("approval ledger and request-id reuse across retries", () => {
  const rows = approvalLedger([ready({ stock_action: "add" }), ready({ number: 2, received_quantity: "0" }), ready({ number: 3, decision: "exclude" })], true);
  assert.deepEqual(rows.map((r) => r.tone), ["add", "none"]);
  const mem = new Map<string, string>();
  const storage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  let n = 0;
  const gen = () => `req-${++n}`;
  const a = approvalRequestId("inv", "3:1", storage, gen);
  const b = approvalRequestId("inv", "3:1", storage, gen);
  assert.equal(b.request_id, a.request_id);
  assert.equal(b.reused, true);
  assert.notEqual(approvalRequestId("inv", "4:1", storage, gen).request_id, a.request_id, "changed review → new id");
  forgetApprovalRequest("inv", storage);
  assert.equal(mem.size, 0);
});

test("portion preview input: saved recipe sends recipe_id only; draft lines need distinct ingredients", () => {
  const ingredients = [{ id: "masa", name: "Masa", unit: "kg" }, { id: "sal", name: "Sal", unit: "" }] as Ingredient[];
  const lines = [
    { stock_item_id: "masa", unit: "kg", quantityText: "2,4" },
    { stock_item_id: "masa", unit: "kg", quantityText: "1" },
    { stock_item_id: "sal", unit: "", quantityText: "0" },
  ];
  const issues = portionIssues("0", lines, ingredients).map((i) => i.message);
  assert.ok(issues.includes("El rinde debe ser mayor que 0"));
  assert.ok(issues.includes("Masa aparece dos veces · suma las cantidades"));
  assert.ok(issues.includes("Cantidad mayor que 0"));
  assert.ok(issues.includes("El ingrediente no tiene unidad de stock"));
  assert.deepEqual(portionInput({ serviceDate: "2026-12-07", recipeId: "r1", yieldText: "12", lines, netPrice: null, fee: null }), { service_date: "2026-12-07", recipe_id: "r1" });
  const draft = portionInput({ serviceDate: "2026-12-07", recipeId: null, yieldText: "12", lines: lines.slice(0, 1), netPrice: 8400, fee: 0 });
  assert.equal(draft.yield_portions, "12");
  assert.equal(draft.lines?.[0].quantity, "2.4");
  assert.equal(draft.variable_fee_clp, 0, "a known zero fee is sent, not dropped");
});

test("state chips and Spanish errors", () => {
  assert.equal(stateChip({ review_state: "needs_review", lines_blocking: 2, kind: "xml" }).label, "Bloqueada · 2 líneas");
  assert.equal(stateChip({ review_state: "needs_review", kind: "pdf", extraction_status: "partial" }).tone, "attention");
  assert.equal(stateChip({ review_state: "approved_unsynced", kind: "xml" }).label, "Aprobada · sin stock");
  assert.match(errorMessage(new Error("x")), /Revisa la conexión/);
  const row = new PurchasingRequestError(400, "invalid_sales_export_row", { line_number: 41, field: "Precio (Neto)" } as never, false);
  assert.match(errorMessage(row), /fila 41, columna “Precio \(Neto\)”/);
});
