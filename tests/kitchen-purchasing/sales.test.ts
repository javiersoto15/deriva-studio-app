import assert from "node:assert/strict";
import test from "node:test";
import {
  blockerSentence,
  buildReview,
  draftChanged,
  draftFromImport,
  evidenceBlockers,
  refundCandidates,
  salesFacts,
  saveBlockers,
  tipSummary,
} from "../../src/kitchen-purchasing/sales";
import type { SalesImport, SalesLine } from "../../src/kitchen-purchasing/types";

// Shapes copied from a real local backend response at f58bb297 (synthetic data):
// false/zero fields are omitted by the backend.
const line = (over: Partial<SalesLine>): SalesLine => ({
  id: "x",
  name: "Latte",
  service_date: "2026-11-02",
  kind: "sale",
  net_clp: 3109,
  gross_clp: 3700,
  excluded: false,
  units: "1",
  ...over,
});

function base(): SalesImport {
  return {
    id: "2952504b-2ac2-407a-9050-d169816ab16c",
    from: "2026-11-02",
    to: "2026-11-05",
    created_at: "2026-12-07T22:00:00Z",
    revision: 0,
    line_count: 8,
    included_lines: 8,
    products: [
      { key: "latte", name: "Latte", rows: 2 },
      { key: "latte-promo", name: "Latte promo", rows: 1 },
      { key: "me", name: "Menú Ejecutivo", rows: 2 },
      { key: "brownie", name: "Brownie", rows: 1 },
      { key: "refund-only", name: "Reemb. ensalada", rows: 1 },
    ],
    lines: [
      line({ id: "s1", product_key: "latte", service_date: "2026-11-02" }),
      line({ id: "s2", product_key: "latte", service_date: "2026-11-04" }),
      line({ id: "s3", product_key: "latte-promo", name: "Latte promo", service_date: "2026-11-03" }),
      line({ id: "r1", product_key: "latte", kind: "refund", net_clp: -3109, gross_clp: -3700, service_date: "2026-11-03" }),
      line({ id: "m1", product_key: "me", name: "Menú Ejecutivo", net_clp: 9235, service_date: "2026-11-02" }),
      line({ id: "m2", product_key: "me", name: "Menú Ejecutivo", net_clp: 9235, service_date: "2026-11-03" }),
      line({ id: "b1", product_key: "brownie", name: "Brownie", net_clp: 2269 }),
      line({ id: "x1", product_key: "refund-only", name: "Reemb. ensalada", kind: "refund", net_clp: -7000 }),
      line({ id: "t1", name: "Propina", kind: "tip", net_clp: 800, gross_clp: 800 }),
      line({ id: "t2", name: "Propina", kind: "tip", net_clp: 500, gross_clp: 500 }),
    ],
  };
}

function reviewed(): SalesImport {
  const imp = base();
  imp.reviewed_at = "2026-12-07T22:10:00Z";
  imp.revision = 1;
  const sale = (l: SalesLine, extra: object) => ({ id: l.id, service_date: l.service_date, kind: l.kind, net_clp: l.net_clp, units: l.units, ...extra });
  for (const l of imp.lines!) {
    if (l.kind === "tip") l.sale = { id: l.id, service_date: l.service_date, kind: "tip", net_clp: l.net_clp };
    else if (l.product_key === "latte" || l.product_key === "latte-promo")
      l.sale = sale(l, l.kind === "refund" ? { refund_disposition: "served", refunded_sale_id: "s1", variable_fees_clp: -54 } : { menu_item_id: "latte", variable_fees_clp: l.id === "s1" ? 54 : undefined });
    else if (l.product_key === "me")
      l.sale = sale(l, l.id === "m1"
        ? { executive: true, executive_choices: [{ course: "fondo", option: "pollo" }], variable_fee_unknown: true }
        : { executive: true, variable_fee_unknown: true });
    else if (l.product_key === "brownie") {
      l.excluded = true;
      delete l.sale;
    } else if (l.product_key === "refund-only") l.sale = sale(l, { refund_disposition: "unknown", variable_fee_unknown: true });
  }
  return imp;
}

test("a new import starts with every group unassigned and save blocked with names", () => {
  const imp = base();
  const d = draftFromImport(imp);
  assert.ok(Object.values(d.scopes).every((s) => s === null));
  const blockers = saveBlockers(imp, d);
  assert.equal(blockers.length, 5);
  assert.match(blockerSentence(blockers), /^asigna 5 grupos: Latte, Latte promo, Menú Ejecutivo y 2 más$/);
});

test("tips are summarized read-only and never mapped", () => {
  const imp = base();
  assert.deepEqual(tipSummary(imp), { rows: 2, gross_clp: 1300 });
  const d = draftFromImport(imp);
  for (const p of imp.products!) d.scopes[p.key!] = { scope: "exclude" };
  const body = buildReview(imp, d);
  assert.equal(body.mappings.length, 5);
  assert.ok(!body.evidence?.some((e) => e.line_id.startsWith("t")));
});

test("reopen rehydrates scopes and ALL evidence; refund-only group needs re-selection", () => {
  const imp = reviewed();
  const d = draftFromImport(imp);
  assert.deepEqual(d.scopes.latte, { scope: "menu_item", menu_item_id: "latte" });
  assert.deepEqual(d.scopes.me, { scope: "executive" });
  assert.deepEqual(d.scopes.brownie, { scope: "exclude" });
  assert.equal(d.scopes["refund-only"], null);
  assert.deepEqual(d.reselect, ["refund-only"]);
  // fee present → kept; fee omitted without unknown flag → exactly 0; unknown → unset
  assert.equal(d.evidence.s1.variable_fees_clp, 54);
  assert.equal(d.evidence.s2.variable_fees_clp, 0);
  assert.equal(d.evidence.m2, undefined);
  assert.deepEqual(d.evidence.m1.executive_choices, [{ course: "fondo", option: "pollo" }]);
  assert.equal(d.evidence.r1.refunded_sale_id, "s1");
  assert.equal(d.evidence.r1.refund_disposition, "served");
  // Re-saving after re-selecting the refund-only group re-sends every saved fact.
  d.scopes["refund-only"] = { scope: "menu_item", menu_item_id: "ensalada" };
  const body = buildReview(imp, d);
  const ev = Object.fromEntries((body.evidence ?? []).map((e) => [e.line_id, e]));
  assert.equal(ev.s1.variable_fees_clp, 54);
  assert.equal(ev.s2.variable_fees_clp, 0);
  assert.deepEqual(ev.m1.executive_choices, [{ course: "fondo", option: "pollo" }]);
  assert.equal(ev.r1.refunded_sale_id, "s1");
  assert.equal(ev.x1.refund_disposition, "unknown");
  assert.equal(body.expected_revision, 1);
});

test("evidence that no longer fits the scope is dropped, not sent", () => {
  const imp = reviewed();
  const d = draftFromImport(imp);
  d.scopes["refund-only"] = { scope: "exclude" };
  d.scopes.me = { scope: "menu_item", menu_item_id: "bowl" }; // choices only valid for executive
  const body = buildReview(imp, d);
  const ids = (body.evidence ?? []).map((e) => e.line_id);
  assert.ok(!ids.includes("x1"), "excluded group sends no evidence");
  assert.ok(!(body.evidence ?? []).some((e) => e.executive_choices), "choices dropped for Carta");
});

test("refund candidates: same resolved dish across groups, never after the refund date", () => {
  const imp = reviewed();
  const d = draftFromImport(imp);
  d.scopes["latte-promo"] = { scope: "menu_item", menu_item_id: "latte" };
  const refund = imp.lines!.find((l) => l.id === "r1")!;
  const ids = refundCandidates(imp, d, refund).map((l) => l.id);
  assert.deepEqual(ids, ["s1", "s3"], "same group first; s2 is after the refund");
  d.scopes["latte-promo"] = { scope: "menu_item", menu_item_id: "cappuccino" };
  assert.deepEqual(refundCandidates(imp, d, refund).map((l) => l.id), ["s1"]);
});

test("'No se sirvió' without a link blocks save; optional evidence never does", () => {
  const imp = reviewed();
  const d = draftFromImport(imp);
  d.scopes["refund-only"] = { scope: "menu_item", menu_item_id: "ensalada" };
  assert.equal(saveBlockers(imp, d).length, 0);
  assert.equal(evidenceBlockers(imp, d).length, 0);
  d.evidence.x1 = { refund_disposition: "not_served" };
  assert.equal(evidenceBlockers(imp, d)[0].line.id, "x1");
});

test("carta without a dish blocks save", () => {
  const imp = base();
  const d = draftFromImport(imp);
  for (const p of imp.products!) d.scopes[p.key!] = { scope: "exclude" };
  d.scopes.latte = { scope: "menu_item", menu_item_id: "" };
  assert.equal(saveBlockers(imp, d)[0].reason, "dish_missing");
});

test("facts count from the draft and an untouched reopen is not 'changed'", () => {
  const imp = reviewed();
  const d = draftFromImport(imp);
  const f = salesFacts(imp, d);
  assert.deepEqual(f.refunds, { total: 2, linked: 1 });
  assert.deepEqual(f.choices, { total: 2, withChoices: 1 });
  assert.equal(f.tips.gross_clp, 1300);
  d.scopes["refund-only"] = null;
  assert.equal(draftChanged(imp, d), false);
});
