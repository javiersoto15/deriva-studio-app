import assert from "node:assert/strict";
import test from "node:test";
import { confirmsCurrentItems, type PendingMutation } from "../../src/salon-stock/pending";

/* Which salon saves may close from their own answer, and which must re-read first. */

const at = (id: string, revision: number) => ({ id, revision });
const adjust: PendingMutation = {
  kind: "adjust",
  id: "salon_a",
  payload: { mode: "add", amount: "1", expected_revision: 4, request_id: "r", reason: "" },
};
const withdrawal: PendingMutation = {
  kind: "withdrawal",
  payload: { location: "storage", item_id: "salon_a", taker: "Benja", amount: "1", expected_revision: 4, request_id: "r", reason: "" },
};
const receipt: PendingMutation = {
  kind: "receipt",
  payload: { request_id: "r", item_id: "salon_a", quantity: "1", expected_revision: 4, document_reference: "" },
};
const transfer: PendingMutation = {
  kind: "transfer",
  payload: { request_id: "r", source_item_id: "salon_a", destination_item_id: "salon_b", quantity: "1", expected_source_revision: 4, expected_destination_revision: 7 },
};

test("a first send that answers with the next revision of its item is current", () => {
  for (const change of [adjust, withdrawal, receipt]) {
    assert.equal(confirmsCurrentItems(change, [at("salon_a", 5)], false), true, change.kind);
    assert.equal(confirmsCurrentItems(change, [at("salon_a", 4)], false), false, change.kind);
    assert.equal(confirmsCurrentItems(change, [at("salon_a", 6)], false), false, change.kind);
    assert.equal(confirmsCurrentItems(change, [at("salon_b", 5)], false), false, change.kind);
    assert.equal(confirmsCurrentItems(change, [], false), false, change.kind);
  }
});
test("a retried or replayed operation is never taken as current", () => {
  for (const change of [adjust, withdrawal, receipt])
    assert.equal(confirmsCurrentItems(change, [at("salon_a", 5)], true), false, change.kind);
  assert.equal(confirmsCurrentItems(transfer, [at("salon_a", 5), at("salon_b", 8)], true), false);
});
test("a transfer needs both balances", () => {
  assert.equal(confirmsCurrentItems(transfer, [at("salon_a", 5), at("salon_b", 8)], false), true);
  assert.equal(confirmsCurrentItems(transfer, [at("salon_a", 5)], false), false);
  assert.equal(confirmsCurrentItems(transfer, [at("salon_a", 5), at("salon_b", 7)], false), false);
});
test("operations that change links or fridge counts always re-read", () => {
  const items = [at("salon_a", 1), at("salon_b", 1)];
  const others: PendingMutation[] = [
    // The server may link a new item by name without saying so in its answer.
    { kind: "create", payload: { name: "A", location: "storage", category: "c", category_label: "C", unit: null, package_note: "", quantity: "1", request_id: "r" } },
    { kind: "count", payload: { request_id: "r", rows: [{ item_id: "salon_a", quantity: "1", expected_revision: 0 }] } },
    { kind: "refill", payload: { request_id: "r", rows: [{ count_only: true, destination_item_id: "salon_a", expected_destination_revision: 0, before_quantity: "1" }] } },
    { kind: "correction", payload: { request_id: "r", observation_id: "o", quantity: "1", expected_revision: 0, reason: "x" } },
    { kind: "link", payload: { request_id: "r", source_item_id: "salon_a", destination_item_id: "salon_b" } },
  ];
  for (const change of others)
    assert.equal(confirmsCurrentItems(change, items, false), false, change.kind);
});
