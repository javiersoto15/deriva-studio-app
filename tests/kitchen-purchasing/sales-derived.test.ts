// The Ventas review feeds stock depletion and costing. These tests compare the
// single-pass derivations with the plain per-group definitions they replaced,
// over random imports and edits, on frozen inputs.
import assert from "node:assert/strict";
import test from "node:test";
import { applyChoices, applyFees, executiveDays, executiveSales, linesNeedingFee, suggestScopes } from "../../src/kitchen-purchasing/autoassign";
import {
  buildReview,
  draftChanged,
  draftFromImport,
  evidenceBlockers,
  groups,
  isReviewed,
  linesByProduct,
  persistedReview,
  persistedScope,
  refundCandidates,
  salesFacts,
  saveBlockers,
  tipSummary,
  type EvidenceDraft,
  type SalesDraft,
  type Scope,
} from "../../src/kitchen-purchasing/sales";
import type { Course, ExecutiveChoice, MenuItemOption, SalesImport, SalesLine } from "../../src/kitchen-purchasing/types";

type AutoChoices = Record<string, ExecutiveChoice[]>;

// ---------- the definitions the screen used before ----------
const productLines = (imp: SalesImport, key: string) => (imp.lines ?? []).filter((l) => l.product_key === key);
function plainExecutiveSales(imp: SalesImport, draft: SalesDraft, missing?: Course): SalesLine[] {
  return groups(imp)
    .filter((p) => draft.scopes[p.key!]?.scope === "executive")
    .flatMap((p) => productLines(imp, p.key!))
    .filter((l) => l.kind === "sale" && !l.excluded && !(missing && draft.evidence[l.id]?.executive_choices?.some((c) => c.course === missing)));
}
function plainDays(imp: SalesImport, draft: SalesDraft, auto: AutoChoices) {
  const missing = plainExecutiveSales(imp, draft, "fondo");
  return [...new Set(plainExecutiveSales(imp, draft).map((l) => l.service_date))].sort().map((date) => ({
    date,
    sales: plainExecutiveSales(imp, draft).filter((l) => l.service_date === date).length,
    missingFondo: missing.filter((l) => l.service_date === date),
    autoFilled: Object.keys(auto).filter((id) => imp.lines?.find((l) => l.id === id)?.service_date === date).length,
  }));
}
function plainScopes(imp: SalesImport) {
  return Object.fromEntries(groups(imp).map((p) => [p.key!, isReviewed(imp) ? persistedScope(productLines(imp, p.key!)) : null]));
}
const plainChanged = (imp: SalesImport, draft: SalesDraft) =>
  JSON.stringify(buildReview(imp, draftFromImport(imp))) !== JSON.stringify(buildReview(imp, draft));

function assertSame(imp: SalesImport, draft: SalesDraft, auto: AutoChoices, persisted: string) {
  const index = linesByProduct(imp);
  for (const p of groups(imp)) assert.deepEqual(index.get(p.key!) ?? [], productLines(imp, p.key!));
  assert.deepEqual(executiveSales(imp, draft), plainExecutiveSales(imp, draft));
  assert.deepEqual(executiveSales(imp, draft, "fondo"), plainExecutiveSales(imp, draft, "fondo"));
  assert.deepEqual(executiveDays(imp, draft, auto), plainDays(imp, draft, auto));
  assert.equal(draftChanged(imp, draft, persisted), plainChanged(imp, draft));
  assert.equal(draftChanged(imp, draft), plainChanged(imp, draft));
}

// ---------- random imports and edits ----------
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function freeze<T>(v: T): T {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    Object.values(v).forEach(freeze);
  }
  return v;
}
const NAMES = ["Menú Ejecutivo", "MENU EJECUTIVO", "Café", "cafe", "Ñoquis", "Menú Ejecutivo - Proteica", "Té", "Pan", "Pan", ""];
const DATES = ["2026-10-31", "2026-11-01", "2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01", undefined];
const MENU: MenuItemOption[] = [
  { id: "pan", name: "Pan", category: "pastry" },
  { id: "noquis", name: "Ñoquis", category: "entree" },
  { id: "cafe", name: "Café", category: "coffee" },
];
const COURSES: Course[] = ["entrada", "fondo", "bebida", "queque"];

function world(seed: number) {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const scope = (): Scope | null =>
    pick<Scope | null>([null, { scope: "executive" }, { scope: "exclude" }, { scope: "menu_item", menu_item_id: "" }, { scope: "menu_item", menu_item_id: pick(MENU).id }]);
  function randomImport(id: string): SalesImport {
    const reviewed = r() < 0.5;
    // The last two products have no rows; one product has no key; one key is an Object.prototype name.
    const products = Array.from({ length: 3 + Math.floor(r() * 8) }, (_, i) => ({ key: i === 1 ? "constructor" : `${id}-p${i}`, name: pick(NAMES), category: pick(["Bebidas", "Cocina", undefined]), rows: i }));
    const used = products.slice(0, -2);
    const lines = Array.from({ length: Math.floor(r() * 60) }, (_, i) => {
      const p = pick(used);
      const kind = pick(["sale", "sale", "sale", "refund", "tip"] as const);
      const l = {
        id: `${id}-l${r() < 0.02 ? 0 : i}`,
        source_row: i + 2,
        product_key: kind === "tip" ? pick([undefined, ""]) : r() < 0.05 ? "sin-grupo" : p.key,
        name: p.name,
        service_date: pick(DATES),
        service_time: pick(["00:00", "23:59", undefined]),
        kind,
        units: pick(["1", "0", "-2", "1.5", undefined]),
        net_clp: pick([0, 9235, -9235, 1]),
        gross_clp: pick([0, 10990, -10990, undefined]),
        excluded: reviewed && r() < 0.15,
      } as SalesLine;
      if (reviewed && kind !== "tip" && !l.excluded && r() < 0.8)
        l.sale = {
          id: l.id, service_date: l.service_date, kind, net_clp: l.net_clp,
          ...(r() < 0.5 ? { executive: true, executive_choices: [{ course: pick(COURSES), option: "x" }] } : { menu_item_id: pick(MENU).id }),
          ...(kind === "refund" ? { refund_disposition: pick(["served", "not_served", "unknown"]) } : {}),
          ...(r() < 0.5 ? { variable_fee_unknown: true } : { variable_fees_clp: pick([0, 54, undefined]) }),
        } as SalesLine["sale"];
      return l;
    });
    return freeze({
      id, revision: reviewed ? 1 : 0, from: "2026-10-31", to: "2027-01-01", created_at: "2027-01-02T00:00:00Z", line_count: lines.length,
      products: r() < 0.03 ? undefined : [...products, { name: "Propina", rows: 1 }],
      lines: r() < 0.03 ? undefined : lines,
      ...(reviewed ? { reviewed_at: "2027-01-02T00:00:00Z" } : {}),
    } as SalesImport);
  }
  function edit(imp: SalesImport, draft: SalesDraft, auto: AutoChoices): [SalesDraft, AutoChoices] {
    const line = imp.lines?.length ? pick(imp.lines) : undefined;
    const group = groups(imp).length ? pick(groups(imp)) : undefined;
    const roll = r();
    if (roll < 0.45 && group) return [{ ...draft, scopes: { ...draft.scopes, [group.key!]: scope() }, reselect: draft.reselect.filter((k) => k !== group.key) }, auto];
    if (roll < 0.65) {
      const patch = Object.fromEntries(executiveSales(imp, draft).filter(() => r() < 0.5).map((l) => [l.id, [{ course: pick(COURSES), option: "auto" }]]));
      return [applyChoices(draft, patch), { ...auto, ...patch }];
    }
    if (roll < 0.75) return [applyFees(draft, linesNeedingFee(imp, draft), 2.95), auto];
    if (roll < 0.85) return [draftFromImport(imp), {}];
    if (!line) return [draft, auto];
    const evidence: Record<string, EvidenceDraft> = { ...draft.evidence, [line.id]: { variable_fees_clp: pick([null, 0, 99]), refund_disposition: pick(["not_served", undefined]) } };
    if (r() < 0.3) delete evidence[line.id];
    return [{ ...draft, evidence }, auto];
  }
  return { r, randomImport, edit };
}

test("single-pass sales derivations match the per-group definitions on random imports and edits", () => {
  let days = 0;
  let changed = 0;
  let dirtyChecks = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const { r, randomImport, edit } = world(seed);
    let imp = randomImport("a");
    let persisted = persistedReview(imp);
    let draft = freeze(draftFromImport(imp));
    let auto: AutoChoices = freeze({});
    assert.deepEqual(draft.scopes, plainScopes(imp));
    for (let step = 0; step < 14; step++) {
      if (r() < 0.12) {
        // Switch imports, or receive a fresh server copy while keeping the edits.
        const keep = r() < 0.5;
        imp = randomImport(keep ? "a" : "b");
        persisted = persistedReview(imp);
        draft = freeze(keep ? { ...draft, revision: imp.revision } : draftFromImport(imp));
      }
      const [nextDraft, nextAuto] = edit(imp, draft, auto);
      draft = freeze(nextDraft);
      auto = freeze(nextAuto);
      assertSame(imp, draft, auto, persisted);
      days += executiveDays(imp, draft, auto).length;
      dirtyChecks++;
      if (draftChanged(imp, draft, persisted)) changed++;
    }
  }
  // The generator must exercise both answers, or the comparison proves nothing.
  assert.ok(days > 1000, `days: ${days}`);
  assert.ok(changed > 500 && dirtyChecks - changed > 500, `changed: ${changed} of ${dirtyChecks}`);
});

test("no derivation mutates the import or the draft", () => {
  for (let seed = 1000; seed < 1100; seed++) {
    const { randomImport, edit } = world(seed);
    const imp = randomImport("a");
    let draft = freeze(draftFromImport(imp));
    let auto: AutoChoices = freeze({});
    const before = JSON.stringify(imp);
    // Inputs are deeply frozen, so a write in place throws here.
    for (let step = 0; step < 6; step++) {
      const [d, a] = edit(imp, draft, auto);
      draft = freeze(d);
      auto = freeze(a);
      suggestScopes(imp, draft, freeze(MENU));
      salesFacts(imp, draft);
      saveBlockers(imp, draft);
      evidenceBlockers(imp, draft);
      tipSummary(imp);
      buildReview(imp, draft);
      for (const l of imp.lines ?? []) if (l.kind === "refund") refundCandidates(imp, draft, l);
    }
    assert.equal(JSON.stringify(imp), before);
  }
});
