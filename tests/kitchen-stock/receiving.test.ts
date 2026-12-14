import assert from "node:assert/strict";
import test from "node:test";
import {
  buildReceiptPayload,
  checkKey,
  classifyCandidates,
  draftProblems,
  lineOptions,
  lineProblem,
  readPendingReceipt,
  receiptRecovery,
  santiagoDayStart,
  writePendingReceipt,
  type ReceiptDraft,
  type ReceiptDraftLine,
} from "../../src/kitchen-stock/receiving";
import type { ReceiptCandidates } from "../../src/kitchen-purchasing/types";

const ARRIVED = "2026-12-14T12:40:00.000Z"; // 09:40 Santiago (UTC−3)
const candidates = (list: ReceiptCandidates["candidates"]): ReceiptCandidates => ({ stock_revision: 7, stock_unit: "kg", candidates: list });

test("Santiago day start is local midnight", () => {
  assert.equal(santiagoDayStart(ARRIVED), "2026-12-14T03:00:00.000Z");
  assert.equal(santiagoDayStart("2026-12-15T02:30:00.000Z"), "2026-12-14T03:00:00.000Z");
});

test("classify: same-quantity add after arrival may be this delivery; earlier same-day adds are distinct", () => {
  const c = classifyCandidates(
    candidates([
      { movement_id: "after", action: "link_existing", quantity: "5", recorded_at: "2026-12-14T12:52:00Z" },
      { movement_id: "before", action: "link_existing", quantity: "5", recorded_at: "2026-12-14T11:00:00Z" },
      { movement_id: "count-before", action: "included_in_count", observed_at: "2026-12-14T11:30:00Z" },
    ]),
    ARRIVED,
    { quantity: "6.2" },
    "k",
  );
  assert.deepEqual(c.sameDelivery.map((x) => x.movement_id), ["after"]);
  assert.deepEqual(c.earlier.map((x) => x.movement_id), ["before"]);
  assert.equal(c.countsAfter.length, 0);
  assert.deepEqual(lineOptions(c).map((o) => o.action), ["link_existing", "add"]);
});

test("a count after arrival blocks adding: only 'already in that count' is offered", () => {
  const c = classifyCandidates(
    candidates([
      { movement_id: "late", action: "included_in_count", observed_at: "2026-12-14T14:00:00Z" },
      { movement_id: "first", action: "included_in_count", observed_at: "2026-12-14T13:05:00Z" },
    ]),
    ARRIVED,
    { quantity: "3.4" },
    "k",
  );
  assert.deepEqual(lineOptions(c), [{ action: "included_in_count", movementId: "first" }]);
});

test("uncounted item with no evidence cannot be received", () => {
  const c = classifyCandidates(candidates([]), ARRIVED, { quantity: null }, "k");
  assert.deepEqual(lineOptions(c), []);
});

const draft = (lines: ReceiptDraftLine[]): ReceiptDraft => ({
  supplierName: " Frutícola del Valle ",
  supplierRut: "",
  reference: "48213",
  receivedAt: "2026-12-14T09:40",
  lines,
});

test("line problems: unchecked → choice → evidence → ok; changing quantity invalidates the check", () => {
  const d = draft([]);
  const line: ReceiptDraftLine = { itemId: "tomate", quantity: "5", evidence: "" };
  assert.equal(lineProblem(line, d.receivedAt), "unchecked");
  const check = classifyCandidates(
    candidates([{ movement_id: "after", action: "link_existing", quantity: "5", recorded_at: "2026-12-14T12:52:00Z" }]),
    ARRIVED,
    { quantity: "6" },
    checkKey(line, d.receivedAt),
  );
  const checked = { ...line, check };
  assert.equal(lineProblem(checked, d.receivedAt), "choice");
  const linked = { ...checked, choice: { action: "link_existing" as const, movementId: "after" } };
  assert.equal(lineProblem(linked, d.receivedAt), "evidence");
  assert.equal(lineProblem({ ...linked, evidence: "La anoté al llegar" }, d.receivedAt), null);
  assert.equal(lineProblem({ ...linked, evidence: "x", quantity: "6" }, d.receivedAt), "unchecked");
});

test("payload: add carries distinct ids for similar additions; link carries movement + evidence only", () => {
  const recv = "2026-12-14T09:40";
  const tom: ReceiptDraftLine = { itemId: "tomate", quantity: "5,0", evidence: "" };
  const tomCheck = classifyCandidates(
    candidates([
      { movement_id: "after", action: "link_existing", quantity: "5", recorded_at: "2026-12-14T12:52:00Z" },
      { movement_id: "before", action: "link_existing", quantity: "5", recorded_at: "2026-12-14T11:00:00Z" },
    ]),
    ARRIVED,
    { quantity: "6" },
    checkKey(tom, recv),
  );
  const lim: ReceiptDraftLine = { itemId: "limon", quantity: "3", evidence: " contada al guardar " };
  const limCheck = classifyCandidates(
    candidates([{ movement_id: "count", action: "included_in_count", observed_at: "2026-12-14T13:05:00Z" }]),
    ARRIVED,
    { quantity: "3.4" },
    checkKey(lim, recv),
  );
  const d = draft([
    { ...tom, check: tomCheck, choice: { action: "add" } },
    { ...lim, check: limCheck, choice: { action: "included_in_count", movementId: "count" } },
  ]);
  assert.deepEqual(draftProblems(d), []);
  const p = buildReceiptPayload(d, "req-1");
  assert.equal(p.supplier_name, "Frutícola del Valle");
  assert.equal(p.reference, "48213");
  assert.ok(!("supplier_rut" in p));
  assert.deepEqual(p.lines[0], {
    stock_item_id: "tomate",
    quantity: "5",
    expected_revision: 7,
    stock_action: "add",
    distinct_receipt_movement_ids: ["after", "before"],
  });
  assert.deepEqual(p.lines[1], {
    stock_item_id: "limon",
    quantity: "3",
    expected_revision: 7,
    stock_action: "included_in_count",
    movement_id: "count",
    evidence: "contada al guardar",
  });
});

test("pending receipt survives reload intact; garbage is ignored", () => {
  const mem = new Map<string, string>();
  const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };
  const payload = {
    request_id: "req-1",
    supplier_name: "X",
    received_at: ARRIVED,
    lines: [{ stock_item_id: "a", quantity: "1", expected_revision: 2, stock_action: "add" as const }],
  };
  writePendingReceipt(store, "uid", payload);
  assert.deepEqual(readPendingReceipt(store, "uid"), payload);
  store.setItem("deriva:kitchen-receipt:pending:uid", '{"request_id":""}');
  assert.equal(readPendingReceipt(store, "uid"), null);
});

test("recovery: only unknown outcomes keep the request; 409s are never retried silently", () => {
  assert.deepEqual(receiptRecovery({ status: null, ambiguous: true }), { keepRequest: true, reauthenticate: false, recheck: false });
  assert.deepEqual(receiptRecovery({ status: 503, ambiguous: true }).keepRequest, true);
  assert.deepEqual(receiptRecovery({ status: 409, ambiguous: false }), { keepRequest: false, reauthenticate: false, recheck: true });
  assert.deepEqual(receiptRecovery({ status: 400, ambiguous: false }).keepRequest, false);
  assert.deepEqual(receiptRecovery({ status: 401, ambiguous: false }), { keepRequest: true, reauthenticate: true, recheck: false });
});
