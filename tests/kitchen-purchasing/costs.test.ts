import assert from "node:assert/strict";
import test from "node:test";
import {
  costCell,
  coverageChip,
  eventDelta,
  filterItems,
  foodCostCell,
  historyRows,
  historySummary,
  lastChangeText,
  rangeFor,
  stepSeries,
} from "../../src/kitchen-purchasing/costs";
import type { CostTimeline, CostTimelineEvent, MenuCostItem, MenuCostLastChange } from "../../src/kitchen-purchasing/types";

const item = (o: Partial<MenuCostItem>): MenuCostItem => ({
  menu_item_id: "x",
  name: "X",
  category_id: "entree",
  price_clp: 10_000,
  net_price_clp: 8_403,
  cost_scope: "kitchen",
  recipe: null,
  coverage: "costed",
  portion_cost_clp: 3_000,
  food_cost_pct: "35.7",
  missing_stock_item_ids: [],
  last_change: null,
  pending_invoice_ids: [],
  ...o,
});

test("missing cost is never shown as zero", () => {
  const missing = item({ coverage: "missing_prices", portion_cost_clp: null, food_cost_pct: null, missing_stock_item_ids: ["a", "b"] });
  assert.equal(costCell(missing), "sin dato");
  assert.equal(foodCostCell(missing), "—");
  assert.deepEqual(coverageChip(missing), { label: "Falta precio · 2", tone: "blocking" });
  assert.equal(costCell(item({ coverage: "outside_kitchen", portion_cost_clp: null })), "no aplica");
  assert.equal(costCell(item({})), "$3.000");
});

const change = (o: Partial<MenuCostLastChange>): MenuCostLastChange => ({
  approved_at: "2026-12-04T15:00:00Z",
  issue_date: "2026-12-01",
  invoice_ids: ["i1"],
  previous_cost_clp: 3_000,
  new_cost_clp: 3_000,
  change_clp: 0,
  change_pct: "0",
  kind: "no_effect",
  no_effect_reason: "rounded_to_same_cost",
  moved_stock_item_ids: [],
  ...o,
});

test("no-effect approvals always carry their reason; changes are signed", () => {
  const t = lastChangeText(change({}));
  assert.equal(t.main, "sin efecto · $0");
  assert.match(t.detail, /redondea al mismo costo/);
  const up = lastChangeText(change({ kind: "increase", change_clp: 240, change_pct: "8.5", new_cost_clp: 3_240, no_effect_reason: null }));
  assert.equal(up.tone, "up");
  assert.match(up.main, /^\+\$240 · \+8,5 %$/);
  assert.equal(lastChangeText(null).main, "sin comparación");
  assert.equal(lastChangeText(change({ previous_cost_clp: null, new_cost_clp: null, change_clp: null, change_pct: null, no_effect_reason: "incomplete_coverage" })).main, "sin efecto");
  assert.equal(lastChangeText(change({ kind: "first_cost", previous_cost_clp: null })).main, "sin comparación");
});

test("filter puts missing data first and searches without accents", () => {
  const items = [
    item({ menu_item_id: "a", name: "Ñoquis", coverage: "costed" }),
    item({ menu_item_id: "b", name: "Café", category_id: "coffee", coverage: "outside_kitchen" }),
    item({ menu_item_id: "c", name: "Budín", coverage: "missing_prices" }),
    item({ menu_item_id: "d", name: "Arroz", coverage: "no_recipe" }),
  ];
  assert.deepEqual(filterItems(items, {}).map((i) => i.menu_item_id), ["c", "d", "a", "b"]);
  assert.deepEqual(filterItems(items, { coverage: "pending" }).map((i) => i.menu_item_id), ["c", "d"]);
  assert.deepEqual(filterItems(items, { query: "cafe" }).map((i) => i.menu_item_id), ["b"]);
  assert.deepEqual(filterItems(items, { category: "coffee" }).map((i) => i.menu_item_id), ["b"]);
});

const ev = (o: Partial<CostTimelineEvent>): CostTimelineEvent => ({
  type: "invoice_approval",
  approved_on: "2026-12-01",
  point: { service_date: "2026-12-01", as_of: "2026-12-02T02:59:59Z" },
  ...o,
});

const timeline = (events: CostTimelineEvent[], baseline: number | null = 3_000): CostTimeline => ({
  basis: "fixed",
  from: "2026-11-09",
  to: "2026-12-08",
  recipe: null,
  baseline: { service_date: "2026-11-08", as_of: "2026-11-09T02:59:59Z", cost_clp: baseline, coverage: "costed", reason: null },
  events,
});

test("step series uses one closing cost per day; pending never steps; gaps stay null", () => {
  const t = timeline([
    ev({ approved_on: "2026-11-20", previous_cost_clp: 3_000, new_cost_clp: 3_100, change_clp: 100, closing_cost_clp: 3_250 }),
    ev({ approved_on: "2026-11-20", previous_cost_clp: 3_100, new_cost_clp: 3_250, change_clp: 150, closing_cost_clp: 3_250 }),
    ev({ type: "pending_invoice", approved_on: null, point: { service_date: "2026-12-08", as_of: "2026-12-08T15:00:00Z" } }),
    ev({ type: "gap", approved_on: null, reason: "missing_price", point: { service_date: "2026-12-01", as_of: "x" } }),
  ]);
  assert.deepEqual(stepSeries(t), [
    { day: "2026-11-09", cost: 3_000 },
    { day: "2026-11-20", cost: 3_250 },
    { day: "2026-12-01", cost: null },
  ]);
  const s = historySummary(t);
  assert.equal(s.today, null);
  assert.equal(s.pending, 1);
  assert.equal(historyRows(t)[0].type, "pending_invoice");
});

test("history summary: low/high/change from known points only", () => {
  const t = timeline([
    ev({ approved_on: "2026-11-15", closing_cost_clp: 2_900, sources: [{ invoice_id: "a", approved_at: "x", effect: "price_change", changed_ingredients: [] }] }),
    ev({ approved_on: "2026-11-25", closing_cost_clp: 3_400, sources: [{ invoice_id: "b", approved_at: "x", effect: "price_change", changed_ingredients: [] }, { invoice_id: "c", approved_at: "x", effect: "no_effect", no_effect_reason: "same_unit_price", changed_ingredients: [] }] }),
  ]);
  const s = historySummary(t);
  assert.equal(s.today, 3_400);
  assert.equal(s.todaySince, "2026-11-25");
  assert.deepEqual(s.low, { day: "2026-11-15", cost: 2_900 });
  assert.equal(s.change, 400);
  assert.equal(s.approvals, 3);
  assert.equal(s.noEffect, 1);
});

test("event delta reasons and first cost", () => {
  assert.equal(eventDelta(ev({ change_clp: 0, previous_cost_clp: 3_000, sources: [{ invoice_id: "a", approved_at: "x", effect: "no_effect", no_effect_reason: "superseded_by_newer_issue", changed_ingredients: [] }] })).detail, "más antigua que la factura vigente; no la reemplaza");
  assert.equal(eventDelta(ev({ change_clp: null, previous_cost_clp: null, new_cost_clp: 2_000 })).main, "sin comparación");
  assert.equal(eventDelta(ev({ change_clp: -300, previous_cost_clp: 3_000 })).main, "−$300 · −10 %");
});

test("ranges are inclusive and never exceed 366 days", () => {
  assert.deepEqual(rangeFor("30", "2026-12-08"), { from: "2026-11-09", to: "2026-12-08" });
  assert.deepEqual(rangeFor("365", "2026-12-08"), { from: "2025-12-08", to: "2026-12-08" });
});
