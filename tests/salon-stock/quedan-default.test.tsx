import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { RefillEditor } from "../../app/(admin)/stock-salon/_components/SalonOperations";
import {
  buildRefillRows,
  checkRefill,
  patchRefillDraft,
  quedanMode,
  refillLines,
  type RefillDraftMap,
  type RefillLine,
} from "../../src/salon-stock/operations";
import type { Location, SalonItem } from "../../src/salon-stock/types";

/* Quedan starts on the saved fridge balance; only confirmed, changed or refilled rows count. */

const item = (id: string, location: Location, name: string, quantity: string | null, revision = 2): SalonItem => ({
  id,
  name,
  location,
  category: "bebidas",
  category_label: "Bebidas",
  category_is_inferred: false,
  quantity,
  unit: "unidades",
  package_note: "",
  source_markers: [],
  source_notes: [],
  source_line: "",
  source_row_id: "t",
  source_section: "BEBIDAS",
  observation: { observed_at: null, date: null, period: null, precision: "unknown", source: null },
  revision,
  updated_at: "2026-12-15T18:00:00Z",
});
const fA = item("salon_fa", "fridge", "Agua", "5", 4);
const sA = item("salon_sa", "storage", "Agua", "20", 7);
const fB = item("salon_fb", "fridge", "Berries", "2", 3);
const sB = item("salon_sb", "storage", "Berries", "10", 5);
const fZ = item("salon_fz", "fridge", "Zeta", "0", 6);
const sZ = item("salon_sz", "storage", "Zeta", "8", 2);
const fN = item("salon_fn", "fridge", "Nuevo", null, 1);
const sN = item("salon_sn", "storage", "Nuevo", "9", 1);
const fU = item("salon_fu", "fridge", "Único", "1", 9); // unlinked
const links = [
  { source_item_id: "salon_sa", destination_item_id: "salon_fa" },
  { source_item_id: "salon_sb", destination_item_id: "salon_fb" },
  { source_item_id: "salon_sz", destination_item_id: "salon_fz" },
  { source_item_id: "salon_sn", destination_item_id: "salon_fn" },
];
const lines = refillLines([fA, sA, fB, sB, fZ, sZ, fN, sN, fU], links);
const line = (id: string) => lines.find((l) => l.destination.id === id)!;
/** Apply edits in order through the same reducer the editor uses. */
const apply = (l: RefillLine, ...patches: Parameters<typeof patchRefillDraft>[2][]) =>
  patches.reduce((d, p) => patchRefillDraft(l, d, p), undefined as ReturnType<typeof patchRefillDraft> | undefined)!;

test("untouched rows never count, whatever is displayed", () => {
  assert.deepEqual(buildRefillRows({}, lines).rows, []);
  for (const l of lines) assert.equal(checkRefill(l).state, "empty");
  assert.equal(quedanMode(line("salon_fa")), "saved");
  assert.equal(quedanMode(line("salon_fn")), "unknown");
  // Refill 0 alone is not a count either.
  assert.equal(checkRefill(line("salon_fa"), apply(line("salon_fa"), { quantity: "0" })).state, "empty");
});

test("Sin cambios confirms the saved balance (0 included) and can be undone", () => {
  const a = apply(line("salon_fa"), { confirmed: true, base: "5" });
  const z = apply(line("salon_fz"), { confirmed: true, base: "0" });
  const { rows } = buildRefillRows({ salon_fa: a, salon_fz: z }, lines);
  assert.deepEqual(rows, [
    { count_only: true, destination_item_id: "salon_fa", expected_destination_revision: 4, before_quantity: "5" },
    { count_only: true, destination_item_id: "salon_fz", expected_destination_revision: 6, before_quantity: "0" },
  ]);
  const undone = patchRefillDraft(line("salon_fa"), a, { confirmed: false });
  assert.equal(checkRefill(line("salon_fa"), undone).state, "empty");
});

test("a changed count counts; Deshacer returns to the uncounted saved value", () => {
  const typed = apply(line("salon_fa"), { before: "3" });
  assert.deepEqual(checkRefill(line("salon_fa"), typed), { state: "count", before: "3" });
  assert.equal(quedanMode(line("salon_fa"), typed), "typed");
  const zero = apply(line("salon_fa"), { before: "0" });
  assert.deepEqual(checkRefill(line("salon_fa"), zero), { state: "count", before: "0" });
  const back = patchRefillDraft(line("salon_fa"), typed, { before: null, confirmed: false });
  assert.equal(checkRefill(line("salon_fa"), back).state, "empty");
});

test("a positive refill alone uses the displayed saved balance, unless the count was edited", () => {
  const implicit = apply(line("salon_fb"), { quantity: "4" });
  assert.equal(quedanMode(line("salon_fb"), implicit), "implicit");
  assert.deepEqual(buildRefillRows({ salon_fb: implicit }, lines).rows, [
    {
      source_item_id: "salon_sb",
      destination_item_id: "salon_fb",
      expected_source_revision: 5,
      expected_destination_revision: 3,
      before_quantity: "2",
      quantity: "4",
    },
  ]);
  const edited = patchRefillDraft(line("salon_fb"), implicit, { before: "1" });
  assert.equal(buildRefillRows({ salon_fb: edited }, lines).rows[0].before_quantity, "1");
  // 0 saved + refill is a valid count of 0.
  const z = apply(line("salon_fz"), { quantity: "3" });
  assert.equal(buildRefillRows({ salon_fz: z }, lines).rows[0].before_quantity, "0");
});

test("clearing the count never reapplies the saved amount to a refill", () => {
  const d = apply(line("salon_fb"), { quantity: "4" }, { before: "" });
  assert.equal(checkRefill(line("salon_fb"), d).state, "missing_before");
  const built = buildRefillRows({ salon_fb: d }, lines);
  assert.deepEqual(built.rows, []);
  assert.deepEqual(built.issues, ["salon_fb"]);
});

test("clearing the refill alone removes the implicit count", () => {
  const d = apply(line("salon_fb"), { quantity: "4" }, { quantity: "" });
  assert.equal(checkRefill(line("salon_fb"), d).state, "empty");
  assert.deepEqual(buildRefillRows({ salon_fb: d }, lines).rows, []);
  // ...but keeps an explicit confirmation.
  const c = apply(line("salon_fb"), { confirmed: true, base: "2" }, { quantity: "4" }, { quantity: "" });
  assert.deepEqual(checkRefill(line("salon_fb"), c), { state: "count", before: "2" });
});

test("unknown saved balance stays blank: a refill needs a typed count", () => {
  const d = apply(line("salon_fn"), { quantity: "4" });
  assert.equal(checkRefill(line("salon_fn"), d).state, "missing_before");
  const typed = patchRefillDraft(line("salon_fn"), d, { before: "1" });
  assert.equal(buildRefillRows({ salon_fn: typed }, lines).rows[0].before_quantity, "1");
});

test("a refreshed saved balance is never substituted without review", () => {
  const confirmed = apply(line("salon_fa"), { confirmed: true, base: "5" });
  const implicit = apply(line("salon_fb"), { quantity: "4" });
  const typed = apply(line("salon_fz"), { before: "2" });
  const refreshed = refillLines(
    [{ ...fA, quantity: "7", revision: 5 }, sA, { ...fB, quantity: "3", revision: 4 }, sB, { ...fZ, quantity: "6", revision: 7 }, sZ, fN, sN, fU],
    links,
  );
  const r = (id: string) => refreshed.find((l) => l.destination.id === id)!;
  assert.deepEqual(checkRefill(r("salon_fa"), confirmed), { state: "stale_saved", was: "5", now: "7" });
  assert.deepEqual(checkRefill(r("salon_fb"), implicit), { state: "stale_saved", was: "2", now: "3" });
  // Further refill edits keep the old snapshot, so the row stays stopped.
  const again = patchRefillDraft(r("salon_fb"), implicit, { quantity: "5" });
  assert.equal(checkRefill(r("salon_fb"), again).state, "stale_saved");
  // Typed counts are the user's own numbers: kept exactly.
  assert.deepEqual(checkRefill(r("salon_fz"), typed), { state: "count", before: "2" });
  const built = buildRefillRows({ salon_fa: confirmed, salon_fb: implicit, salon_fz: typed }, refreshed);
  assert.deepEqual(built.issues, ["salon_fa", "salon_fb"]);
  // Reconfirming takes the new value explicitly.
  const re = patchRefillDraft(r("salon_fa"), confirmed, { confirmed: true, base: "7" });
  assert.deepEqual(checkRefill(r("salon_fa"), re), { state: "count", before: "7" });
});

test("a restored pending draft keeps its exact counts", () => {
  const restored = { before: "5", quantity: "4" };
  const refreshed = refillLines([{ ...fB, quantity: "9" }, sB], links);
  const rows = buildRefillRows({ salon_fb: restored }, refreshed).rows;
  assert.equal(rows[0].before_quantity, "5");
});

test("editor: Sin cambios / Deshacer controls, muted saved values, stale message", () => {
  const render = (drafts: RefillDraftMap, ls = lines) =>
    renderToStaticMarkup(
      createElement(RefillEditor, {
        lines: ls,
        drafts,
        query: "",
        locked: false,
        canConfirmLinks: false,
        onQuery: () => {},
        onChange: () => {},
        onReview: () => {},
      }),
    );
  const blank = render({});
  // Every row with a known saved balance has an unpressed confirm; unknown has none.
  assert.equal((blank.match(/class="salon-refill-confirm" aria-pressed="false"/g) ?? []).length, 4);
  assert.ok(blank.includes('aria-label="Sin cambios: quedan 0 en Zeta"'));
  assert.ok(!blank.includes("Sin cambios: quedan — en Nuevo"));
  assert.ok(blank.includes('data-quedan="unknown"'));
  assert.equal((blank.match(/is-saved"[^>]*value="5"/g) ?? []).length, 1);
  assert.ok(blank.includes("0 de 5 contados"));
  assert.ok(blank.includes("Aún no se cuenta: toca «Sin cambios» o anota lo que cuentas."));
  const used = render({
    salon_fa: apply(line("salon_fa"), { confirmed: true, base: "5" }),
    salon_fb: apply(line("salon_fb"), { quantity: "4" }),
    salon_fz: apply(line("salon_fz"), { before: "1" }),
  });
  assert.ok(used.includes('aria-pressed="true"'));
  assert.ok(used.includes('data-quedan="confirmed"') && used.includes('data-quedan="implicit"') && used.includes('data-quedan="typed"'));
  assert.ok(used.includes('aria-label="Deshacer: volver a lo registrado en Zeta"'));
  assert.ok(!used.includes("Sin cambios: quedan 2 en Berries"), "implicit row hides the confirm");
  assert.ok(used.includes("3 de 5 contados") && used.includes("1 con reposición"));
  const stale = render(
    { salon_fa: apply(line("salon_fa"), { confirmed: true, base: "5" }) },
    refillLines([{ ...fA, quantity: "7" }, sA], links),
  );
  assert.ok(stale.includes("El registro cambió de 5 a 7 mientras contabas."));
  assert.ok(stale.includes('aria-pressed="false"'));
  assert.ok(stale.includes("0 de 1 contados"));
});

test("37 rows: untouched send nothing; any mix stays partial and in display order", () => {
  const many = Array.from({ length: 37 }, (_, i) =>
    item(`salon_m${String(i).padStart(2, "0")}`, "fridge", `M${String(i).padStart(2, "0")}`, String(i % 4)),
  );
  const ls = refillLines(many, []);
  assert.deepEqual(buildRefillRows({}, ls).rows, []);
  const drafts: RefillDraftMap = {};
  ls.forEach((l, i) => {
    if (i % 3 === 0) drafts[l.destination.id] = patchRefillDraft(l, undefined, { confirmed: true, base: l.destination.quantity });
    if (i % 5 === 1) drafts[l.destination.id] = patchRefillDraft(l, undefined, { before: "9" });
  });
  const { rows, issues } = buildRefillRows(drafts, ls);
  assert.deepEqual(issues, []);
  assert.equal(rows.length, Object.keys(drafts).length);
  assert.deepEqual(rows.map((r) => r.destination_item_id), ls.map((l) => l.destination.id).filter((id) => drafts[id]));
});
