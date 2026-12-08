import assert from "node:assert/strict";
import test from "node:test";
import {
  buildStock,
  countCandidates,
  countPlacement,
  depletionRows,
  editValue,
  gapsFor,
  historyCoversWindow,
  newStockRow,
  parseStockQuantity,
  pickCount,
  santiagoDate,
  staleSources,
  stockIssues,
  uncountedUsed,
  unitDrift,
  windowMovements,
  type StockDraftRow,
} from "../../src/kitchen-purchasing/depletion";
import type { ContributionReport, Ingredient } from "../../src/kitchen-purchasing/types";
import type { HistoryEntry } from "../../src/kitchen-stock/types";

const rucula: Ingredient = { id: "kitchen_rucula", name: "Rúcula", unit: "kg" };
const tomate: Ingredient = { id: "kitchen_tomate", name: "Tomate", unit: "unidades" };
const row = (i: Ingredient, values: Partial<StockDraftRow["values"]> = {}): StockDraftRow => {
  const r = newStockRow(i)!;
  return { ...r, values: { ...r.values, ...values } };
};
const entry = (over: Partial<HistoryEntry>): HistoryEntry => ({
  id: `h${over.revision ?? 1}`,
  item_id: rucula.id,
  mode: "set",
  amount: "0",
  before: null,
  after: null,
  revision: 1,
  reason: "",
  actor: "Ana",
  created_at: "2026-12-01T12:00:00Z",
  ...over,
});

test("Chilean decimals: comma decimal, dot thousands, ambiguous 3-digit dot rejected", () => {
  const ok = (s: string) => {
    const p = parseStockQuantity(s);
    assert.ok(p.ok, s);
    return p.value;
  };
  const bad = (s: string) => {
    const p = parseStockQuantity(s);
    assert.ok(!p.ok, s);
    return p.message;
  };
  assert.equal(ok(""), null, "blank = unknown");
  assert.equal(ok("   "), null);
  assert.equal(ok("0"), "0", "explicit zero = confirmed");
  assert.equal(ok("0,000"), "0");
  assert.equal(ok(" 1,2 "), "1.2", "outer whitespace trimmed");
  assert.equal(ok("0,8"), "0.8");
  assert.equal(ok("1500"), "1500");
  assert.equal(ok("1.500,25"), "1500.25");
  assert.equal(ok("1.234.567"), "1234567");
  assert.equal(ok("2.5"), "2.5", "single dot with 1–2 decimals is a decimal");
  assert.equal(ok("007,50"), "7.5");
  assert.equal(ok("999999999,999"), "999999999.999", "backend MaxQuantity");
  assert.match(bad("1000000000"), /Máximo 999\.999\.999,999/, "MaxQuantity + 1 unit");
  assert.match(bad("1.500"), /Ambiguo: escribe 1500 o 1,500/);
  assert.match(bad("1 2"), /Sin espacios/, "no silent concatenation");
  assert.match(bad("1,2345"), /Máximo 3 decimales/);
  assert.match(bad("-1"), /negativo/);
  bad("1,2,3");
  bad("abc");
});

test("payload: unknown fields are omitted, confirmed zeros sent, units exact (no conversion)", () => {
  const rows = [
    row(rucula, { opening: "1,2", closing: "0,8", received: "0", transfer_in: "0", transfer_out: "0", supplier_returns: "0", waste: "0,05", staff_use: "0" }),
    row(tomate, { opening: "24", closing: "" }),
  ];
  assert.deepEqual(buildStock(rows), [
    { stock_item_id: "kitchen_rucula", unit: "kg", opening: "1.2", closing: "0.8", received: "0", transfer_in: "0", transfer_out: "0", supplier_returns: "0", waste: "0.05", staff_use: "0" },
    { stock_item_id: "kitchen_tomate", unit: "unidades", opening: "24" },
  ]);
  assert.equal(JSON.stringify(buildStock([row(tomate)])), '[{"stock_item_id":"kitchen_tomate","unit":"unidades"}]', "nothing pre-filled");
});

test("ingredients without a stock unit cannot be added; duplicates and bad numbers block", () => {
  assert.equal(newStockRow({ id: "x", name: "Sal", unit: null }), null);
  assert.equal(newStockRow({ id: "x", name: "Sal", unit: "  " }), null);
  const issues = stockIssues([row(rucula), row(rucula, { opening: "1.500" })]).map((i) => i.message);
  assert.ok(issues.includes("Rúcula aparece dos veces"));
  assert.ok(issues.some((m) => m.startsWith("Ambiguo")));
});

test("canonical unit drift against the live catalog is detected", () => {
  const rows = [row(rucula), row(tomate)];
  const drift = unitDrift(rows, [{ ...rucula, unit: "g" }]);
  assert.deepEqual(drift.map((d) => [d.row.stock_item_id, d.unit]), [["kitchen_rucula", "g"], ["kitchen_tomate", null]]);
  assert.deepEqual(unitDrift(rows, [rucula, tomate]), []);
});

test("Santiago dates: a 23:30 count on Dec 1 local is Dec 2 UTC but belongs to Dec 1", () => {
  assert.equal(santiagoDate("2026-12-02T02:30:00Z"), "2026-12-01");
  const late = entry({ created_at: "2026-12-02T02:30:00Z" });
  assert.equal(countPlacement(late, "2026-12-02", "2026-12-05"), "before");
  assert.equal(countPlacement(entry({ created_at: "2026-12-02T13:00:00Z" }), "2026-12-02", "2026-12-05"), "start");
  assert.equal(countPlacement(entry({ created_at: "2026-12-06T02:00:00Z" }), "2026-12-02", "2026-12-05"), "end");
});

test("count candidates are explicit set/create rows only; no implicit choice", () => {
  const entries = [
    entry({ revision: 5, mode: "add", amount: "2", after: "3" }),
    entry({ revision: 4, mode: "set", after: "1.2" }),
    entry({ revision: 3, mode: "set", after: null }),
    entry({ revision: 1, mode: "create", after: "5" }),
  ];
  assert.deepEqual(countCandidates(entries).map((e) => e.revision), [4, 1]);
});

test("picking a ledger count: canonical '1.500' from the backend becomes 1,5 — never 1500 or an error", () => {
  const picked = pickCount(row(rucula), "opening", entry({ revision: 9, after: "1.500", created_at: "2026-12-01T22:00:00Z" }), "2026-12-02", "2026-12-02");
  assert.equal(picked.values.opening, "1,500");
  assert.deepEqual(parseStockQuantity(picked.values.opening), { ok: true, value: "1.5" });
  assert.equal(buildStock([picked])[0].opening, "1.5");
  assert.equal(picked.sources.opening?.revision, 9);
  assert.deepEqual(staleSources(picked, "2026-12-02", "2026-12-02"), []);
  assert.deepEqual(staleSources(picked, "2026-12-01", "2026-12-02"), ["opening"], "date change flags the pick");
  assert.equal(editValue(picked, "opening", "1,4").sources.opening, undefined, "hand edit drops the ledger source");
  assert.equal(editValue(picked, "waste", "0").sources.opening?.revision, 9);
});

test("window movements: in-window add/subtract summed as evidence, nothing classified or filled", () => {
  const entries = [
    entry({ revision: 7, mode: "add", amount: "0.4", created_at: "2026-12-06T03:00:00Z", reason: "factura 123" }), // Dec 6 00:00 local → outside
    entry({ revision: 6, mode: "subtract", amount: "0.05", created_at: "2026-12-05T20:00:00Z", reason: "merma" }),
    entry({ revision: 5, mode: "add", amount: "1.25", created_at: "2026-12-03T12:00:00Z" }),
    entry({ revision: 4, mode: "add", amount: "0.005", created_at: "2026-12-02T12:00:00Z" }),
    entry({ revision: 3, mode: "set", after: "1.2", created_at: "2026-12-02T11:00:00Z" }),
  ];
  const ev = windowMovements(entries, "2026-12-02", "2026-12-05");
  assert.equal(ev.added, "1.255", "exact milli sum, no float drift");
  assert.equal(ev.addCount, 2);
  assert.equal(ev.subtracted, "0.05");
  assert.equal(ev.entries.length, 3);
  const r = row(rucula);
  assert.equal(r.values.received, "", "evidence never fills received");
});

test("history coverage: missing or partial pages are reported, not assumed complete", () => {
  const page = [entry({ revision: 30, created_at: "2026-12-04T12:00:00Z" })];
  assert.equal(historyCoversWindow(page, true, "2026-12-02"), false, "more pages and oldest is inside window");
  assert.equal(historyCoversWindow([...page, entry({ revision: 10, created_at: "2026-11-30T12:00:00Z" })], true, "2026-12-02"), true);
  assert.equal(historyCoversWindow(page, false, "2026-12-02"), true, "no more pages = complete");
  assert.equal(historyCoversWindow([], true, "2026-12-02"), false);
});

test("readback: pilot Rúcula example and backend gaps render per ingredient, nulls preserved", () => {
  const report = {
    depletion: [
      { stock_item_id: "kitchen_rucula", unit: "kg", observed: "0.4", known_recipe_usage: "0.32", expected: "0.37", unexplained: "0.03", observed_per_service_day: "0.4", days_of_cover: "2" },
      { stock_item_id: "kitchen_tomate", unit: "unidades", observed: null, known_recipe_usage: "6", expected: null, unexplained: null, observed_per_service_day: null, days_of_cover: null },
    ],
    gaps: [
      { source_id: "kitchen_tomate", code: "recipe_stock_unit_conflict", detail: "kg" },
      { source_id: "kitchen_tomate", code: "stock_balance_or_movement_missing" },
      { source_id: "kitchen_tomate", code: "ingredient_price_missing", detail: "kitchen_tomate" },
      { source_id: "kitchen_palta", code: "stock_observation_missing" },
      { source_id: "kitchen_palta", code: "stock_observation_missing" },
    ],
  } as ContributionReport;
  const [r, t] = depletionRows(report);
  assert.deepEqual([r.observed, r.expected, r.unexplained, r.days_of_cover], ["0.4", "0.37", "0.03", "2"]);
  assert.equal(t.observed, null);
  assert.deepEqual(gapsFor(report, "kitchen_tomate").map((g) => g.code), ["recipe_stock_unit_conflict", "stock_balance_or_movement_missing"]);
  assert.deepEqual(gapsFor(report, "kitchen_rucula"), []);
  assert.deepEqual(uncountedUsed(report), ["kitchen_palta"]);
  assert.deepEqual(depletionRows({} as ContributionReport), []);
});

test("draft binding: values are tied to their window; a date change needs reconfirmation", async () => {
  const { draftBinding, clearValues, readDraft, windowKey, hasValues } = await import("../../src/kitchen-purchasing/depletion");
  const empty = { window: windowKey("2026-12-01", "2026-12-05"), rows: [row(rucula)] };
  assert.equal(draftBinding(empty, "2026-12-02", "2026-12-05"), "free", "ingredients without quantities can follow the dates");
  const typed = { window: windowKey("2026-12-01", "2026-12-05"), rows: [row(rucula, { opening: "1,2" })] };
  assert.equal(draftBinding(typed, "2026-12-01", "2026-12-05"), "bound");
  assert.equal(draftBinding(typed, "2026-12-02", "2026-12-05"), "mismatch", "typed totals are period-specific too");
  assert.equal(draftBinding({ ...typed, rows: [row(rucula, { waste: "0" })] }, "2026-12-02", "2026-12-05"), "mismatch", "a confirmed zero is a value");
  const cleared = clearValues(typed.rows);
  assert.equal(hasValues(cleared), false);
  assert.equal(cleared[0].unit, "kg", "ingredient + canonical unit kept");
  assert.deepEqual(readDraft(JSON.stringify(typed)), typed);
  assert.equal(readDraft(JSON.stringify([row(rucula)])), null, "legacy import-only drafts are discarded, not rebound");
  assert.equal(readDraft("{"), null);
});

test("late responses: only the latest request may land, and only for its exact payload", async () => {
  const { createRequestGate } = await import("../../src/kitchen-purchasing/depletion");
  const gate = createRequestGate();
  let shown = null as { key: string; value: string } | null;
  const send = (key: string, delay: number, value: string) => {
    const token = gate.begin();
    return new Promise<void>((resolve) =>
      setTimeout(() => {
        if (gate.isLatest(token)) shown = { key, value };
        resolve();
      }, delay),
    );
  };
  const slow = send('{"from":"2026-12-01"}', 30, "old window");
  const fast = send('{"from":"2026-12-02"}', 5, "new window");
  await Promise.all([slow, fast]);
  assert.deepEqual(shown, { key: '{"from":"2026-12-02"}', value: "new window" }, "slow earlier response dropped");
  const currentKey = '{"from":"2026-12-03"}';
  assert.notEqual(shown!.key, currentKey, "an edit after sending marks the shown result stale");
});
