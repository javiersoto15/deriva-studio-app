import assert from "node:assert/strict";
import test from "node:test";
import {
  applyChoices,
  applyFees,
  executiveSales,
  feeFor,
  fondoOptions,
  linesNeedingFee,
  menuMatches,
  parseFeeRate,
  splitAlternatives,
  suggestChoices,
  suggestScope,
  suggestScopes,
  type DayMenu,
} from "../../src/kitchen-purchasing/autoassign";
import { buildReview, draftFromImport } from "../../src/kitchen-purchasing/sales";
import type { MenuItemOption, Recipe, SalesImport, SalesLine } from "../../src/kitchen-purchasing/types";

// Names, ids and categories copied from the live /admin/menu (2026-12-08).
const MENU: MenuItemOption[] = [
  { id: "americano", name: "Americano", category: "coffee" },
  { id: "latte", name: "Latte", category: "coffee" },
  { id: "chai-latte", name: "Chai Latte", category: "beverage" },
  { id: "chai-latte-2", name: "Chai Latte", category: "beverage" },
  { id: "deli-pastrami", name: "Deli Pastrami", category: "savory" },
  { id: "huerta-asada", name: "Churrasco Italiano", category: "savory" },
  { id: "ensalada-mediterranea", name: "Ensalada Mediterránea", category: "entree" },
  { id: "cuatro-leches", name: "Torta Cuatro Leches", category: "dessert" },
  { id: "tres-leches", name: "Torta Cuatro Leches", category: "dessert" },
  { id: "brownie-chips", name: "Brownie", category: "dessert" },
];

// This week's published Menú Ejecutivo (admin GET 2026-12-08).
const COURSES: Record<string, DayMenu["courses"]> = {
  "2026-12-07": [
    { course: "bebida", name: "Una bebida" },
    { course: "entrada", name: "Ensalada Nordic" },
    { course: "fondo", name: "Pollo a la plancha a lo pobre" },
    { course: "queque", name: "Tutti frutti" },
  ],
  "2026-12-11": [
    { course: "bebida", name: "Una bebida" },
    { course: "entrada", name: "Crema de zapallo y zanahoria" },
    { course: "fondo", name: "Ñoquis con bolognesa o pesto" },
    { course: "queque", name: "Brownie" },
  ],
};
const day = (d: string, recipes: Recipe[] = []): DayMenu => ({ courses: COURSES[d] ?? [], recipes });

test("scope: exact and variation names match the carta; bar items are excluded", () => {
  assert.deepEqual(suggestScope({ name: "Deli Pastrami" }, MENU)?.scope, { scope: "menu_item", menu_item_id: "deli-pastrami" });
  assert.deepEqual(suggestScope({ name: "ensalada mediterranea" }, MENU)?.scope, { scope: "menu_item", menu_item_id: "ensalada-mediterranea" });
  assert.deepEqual(suggestScope({ name: "Americano - Doble" }, MENU)?.scope, { scope: "exclude" });
  assert.match(suggestScope({ name: "Latte" }, MENU)!.reason, /barra/);
  // Same name twice on the carta, both bar: still clearly excluded.
  assert.deepEqual(suggestScope({ name: "Chai Latte" }, MENU)?.scope, { scope: "exclude" });
});

test("scope: ambiguous kitchen names and unknown products get no suggestion", () => {
  assert.equal(suggestScope({ name: "Torta Cuatro Leches" }, MENU), null);
  assert.equal(suggestScope({ name: "Sándwich misterioso", category: "Cocina" }, MENU), null);
  // A prefix only counts at a word boundary.
  assert.deepEqual(menuMatches("Lattecito", MENU), []);
});

test("scope: Menú Ejecutivo by name or category; bar category when off the carta", () => {
  assert.deepEqual(suggestScope({ name: "Menú Ejecutivo" }, MENU)?.scope, { scope: "executive" });
  assert.deepEqual(suggestScope({ name: "Almuerzo", category: "Menú Ejecutivo" }, MENU)?.scope, { scope: "executive" });
  assert.deepEqual(suggestScope({ name: "Agua con gas", category: "Bebidas" }, MENU)?.scope, { scope: "exclude" });
});

const line = (over: Partial<SalesLine>): SalesLine => ({
  id: "x", name: "Menú Ejecutivo", service_date: "2026-12-07", kind: "sale", net_clp: 9235, gross_clp: 10990, excluded: false, units: "1", ...over,
});

function imp(): SalesImport {
  return {
    id: "2952504b-2ac2-407a-9050-d169816ab16c", from: "2026-12-07", to: "2026-12-11", created_at: "2026-12-11T22:00:00Z",
    revision: 0, line_count: 6, included_lines: 6,
    products: [
      { key: "me", name: "Menú Ejecutivo", rows: 3 },
      { key: "deli", name: "Deli Pastrami", rows: 1 },
      { key: "torta", name: "Torta Cuatro Leches", rows: 1 },
    ],
    lines: [
      line({ id: "m1", product_key: "me" }),
      line({ id: "m2", product_key: "me", name: "Menú Ejecutivo - Proteica" }),
      line({ id: "m3", product_key: "me", service_date: "2026-12-11" }),
      line({ id: "d1", product_key: "deli", name: "Deli Pastrami", net_clp: 8655, gross_clp: 10300 }),
      line({ id: "c1", product_key: "torta", name: "Torta Cuatro Leches", net_clp: 4202, gross_clp: 5000 }),
      line({ id: "t1", name: "Propina", kind: "tip", net_clp: 800, gross_clp: 800 }),
    ],
  };
}

test("suggestScopes fills only unassigned groups and leaves ambiguity open", () => {
  const i = imp();
  const d = draftFromImport(i);
  d.scopes.deli = { scope: "exclude" }; // operator already chose
  const s = suggestScopes(i, d, MENU);
  assert.deepEqual(Object.keys(s).sort(), ["me"]);
});

test("choices: entrada and queque from a single-option day; fondo only when the row names it", () => {
  assert.deepEqual(suggestChoices(line({}), day("2026-12-07")), [
    { course: "entrada", option: "ensalada-nordic" },
    { course: "queque", option: "tutti-frutti" },
  ]);
  assert.deepEqual(suggestChoices(line({ name: "Menú Ejecutivo - Proteica" }), day("2026-12-07")), [
    { course: "entrada", option: "ensalada-nordic" },
    { course: "fondo", option: "ensalada-proteica" },
    { course: "queque", option: "tutti-frutti" },
  ]);
  // Never a bebida, never the plato del día by assumption.
  assert.ok(!suggestChoices(line({}), day("2026-12-07")).some((c) => c.course === "bebida" || c.course === "fondo"));
});

test("choices: unpublished day suggests nothing; saved recipe options win over the published name", () => {
  assert.deepEqual(suggestChoices(line({ service_date: "2026-12-08" }), day("2026-12-08")), []);
  const recipes: Recipe[] = [
    { id: "r1", version: 1, created_at: "", effective_from: "2026-12-01", yield_portions: "1", lines: [], executive_date: "2026-12-07", course: "entrada", option: "nordic" },
    { id: "r2", version: 1, created_at: "", effective_from: "2026-12-01", yield_portions: "1", lines: [], executive_date: "2026-12-07", course: "entrada", option: "nordic-sin-salmon" },
  ];
  // Two saved entrada options that day: ambiguous, so no entrada.
  assert.deepEqual(suggestChoices(line({}), day("2026-12-07", recipes)), [{ course: "queque", option: "tutti-frutti" }]);
});

test("fondo options split 'con A o B' into the pinned IDs and always offer the proteica", () => {
  assert.deepEqual(splitAlternatives("Ñoquis con bolognesa o pesto"), ["Ñoquis con bolognesa", "Ñoquis con pesto"]);
  assert.deepEqual(splitAlternatives("Pollo a la plancha a lo pobre"), ["Pollo a la plancha a lo pobre"]);
  assert.deepEqual(fondoOptions(day("2026-12-11"), "2026-12-11").map((o) => o.id), ["noquis-con-bolognesa", "noquis-con-pesto", "ensalada-proteica"]);
  assert.deepEqual(fondoOptions(day("2026-12-07"), "2026-12-07").map((o) => o.id), ["pollo-a-la-plancha-a-lo-pobre", "ensalada-proteica"]);
  // Friday: no single fondo, and the row does not name a sauce.
  assert.ok(!suggestChoices(line({ service_date: "2026-12-11" }), day("2026-12-11")).some((c) => c.course === "fondo"));
});

test("applyChoices keeps every course already chosen and reaches the PUT body", () => {
  const i = imp();
  let d = draftFromImport(i);
  d.scopes = { me: { scope: "executive" }, deli: { scope: "menu_item", menu_item_id: "deli-pastrami" }, torta: { scope: "exclude" } };
  d.evidence.m1 = { executive_choices: [{ course: "entrada", option: "otra-entrada" }] };
  d = applyChoices(d, { m1: suggestChoices(line({}), day("2026-12-07")) });
  assert.deepEqual(d.evidence.m1.executive_choices, [
    { course: "entrada", option: "otra-entrada" },
    { course: "queque", option: "tutti-frutti" },
  ]);
  assert.deepEqual(executiveSales(i, d, "fondo").map((l) => l.id), ["m1", "m2", "m3"]);
  const body = buildReview(i, d);
  assert.deepEqual(body.evidence?.find((e) => e.line_id === "m1")?.executive_choices?.map((c) => c.option), ["otra-entrada", "tutti-frutti"]);
});

test("fees: Chilean rate, gross-based rounding, sales only, existing $0 kept", () => {
  assert.equal(parseFeeRate("2,95"), 2.95);
  assert.equal(parseFeeRate("2.95 %"), 2.95);
  assert.equal(parseFeeRate("abc"), null);
  assert.equal(parseFeeRate("25"), null);
  assert.equal(feeFor({ gross_clp: 10990, net_clp: 9235 }, 2.95), 324);
  const i = imp();
  i.lines!.push(line({ id: "r1", product_key: "deli", kind: "refund", net_clp: -8655, gross_clp: -10300 }));
  let d = draftFromImport(i);
  d.scopes = { me: { scope: "executive" }, deli: { scope: "menu_item", menu_item_id: "deli-pastrami" }, torta: { scope: "exclude" } };
  d.evidence.m1 = { variable_fees_clp: 0 };
  const need = linesNeedingFee(i, d);
  assert.deepEqual(need.map((l) => l.id), ["m2", "m3", "d1"]);
  d = applyFees(d, need, 2.95);
  assert.equal(d.evidence.m1.variable_fees_clp, 0);
  assert.equal(d.evidence.d1.variable_fees_clp, 304);
  assert.equal(d.evidence.r1, undefined);
  assert.equal(d.evidence.c1, undefined);
});
