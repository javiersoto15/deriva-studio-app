import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  RefillEditor,
  RefillReview,
} from "../../app/(admin)/stock-salon/_components/SalonOperations";
import {
  buildRefillRows,
  confirmedItems,
  normalizeRefillResult,
  refillLines,
  type RefillRow,
  type StockObservation,
} from "../../src/salon-stock/operations";
import { readPending, writePending } from "../../src/salon-stock/pending";
import type { Location, Movement, SalonItem } from "../../src/salon-stock/types";

/* Contar y reponer: one partial fridge workflow, count-only rows mixed with transfers. */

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
const fU = item("salon_fu", "fridge", "Único", "1", 9); // unlinked
const items = [fA, sA, fB, sB, fU];
const links = [
  { source_item_id: "salon_sa", destination_item_id: "salon_fa" },
  { source_item_id: "salon_sb", destination_item_id: "salon_fb" },
];
const lines = refillLines(items, links);

test("mixed rows: count-only shape is exact, transfer rows unchanged, blanks skipped, input order", () => {
  const { rows, issues } = buildRefillRows(
    {
      salon_fa: { before: "0", quantity: "" }, // explicit 0 count, no refill
      salon_fb: { before: "1", quantity: "4" }, // count + refill
      salon_fu: { before: "3", quantity: "0" }, // unlinked, 0 refill = count only
    },
    lines,
  );
  assert.deepEqual(issues, []);
  assert.deepEqual(rows, [
    {
      count_only: true,
      destination_item_id: "salon_fa",
      expected_destination_revision: 4,
      before_quantity: "0",
    },
    {
      source_item_id: "salon_sb",
      destination_item_id: "salon_fb",
      expected_source_revision: 5,
      expected_destination_revision: 3,
      before_quantity: "1",
      quantity: "4",
    },
    {
      count_only: true,
      destination_item_id: "salon_fu",
      expected_destination_revision: 9,
      before_quantity: "3",
    },
  ]);
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    "before_quantity",
    "count_only",
    "destination_item_id",
    "expected_destination_revision",
  ]);
  // Blank rows are skipped entirely.
  assert.deepEqual(buildRefillRows({ salon_fa: { before: " ", quantity: "" } }, lines).rows, []);
});

test("37-row partial count builds one payload in display order", () => {
  const many = Array.from({ length: 37 }, (_, i) =>
    item(`salon_f${String(i).padStart(2, "0")}`, "fridge", `F${String(i).padStart(2, "0")}`, "1"),
  );
  const ls = refillLines(many, []);
  const drafts = Object.fromEntries(many.map((m, i) => [m.id, { before: i % 3 ? String(i) : "", quantity: "" }]));
  const { rows, issues, overLimit } = buildRefillRows(drafts, ls);
  assert.equal(rows.length, 24);
  assert.equal(issues.length, 0);
  assert.equal(overLimit, false);
  assert.ok(rows.every((r) => "count_only" in r));
});

const obs = (id: string, item_id: string, quantity: string, can_correct: boolean): StockObservation => ({
  id,
  item_id,
  quantity,
  observed_at: "2026-12-15T18:00:00Z",
  revision: 5,
  can_correct,
});
const mixedRows: RefillRow[] = [
  { count_only: true, destination_item_id: "salon_fa", expected_destination_revision: 4, before_quantity: "0" },
  {
    source_item_id: "salon_sb",
    destination_item_id: "salon_fb",
    expected_source_revision: 5,
    expected_destination_revision: 3,
    before_quantity: "1",
    quantity: "4",
  },
];
const count = (fridge: SalonItem, q: string, preview: boolean) => ({
  item: { ...fridge, quantity: q },
  observation: obs(preview ? "" : `o-${fridge.id}`, fridge.id, q, !preview),
  previous_observation: null,
  movements: [],
  net_out: null,
  status: "no_baseline",
});
const move = (kind: Movement["kind"], item_id: string): Movement => ({
  id: `m-${kind}-${item_id}`,
  sequence: 1,
  item_id,
  item_name: "x",
  location: item_id.startsWith("salon_s") ? "storage" : "fridge",
  unit: "unidades",
  kind,
  mode: "set",
  amount: "1",
  before: "0",
  after: "1",
  revision: 5,
  taker: null,
  actor: "staff",
  reason: "",
  created_at: "2026-12-15T18:00:00Z",
});
const mixedResult = (preview: boolean, extra: Record<string, unknown> = {}) => ({
  replayed: false,
  counts: [count(fA, "0", preview), count(fB, "1", preview)],
  items: [
    { ...fA, quantity: "0" },
    { ...sB, quantity: "6" },
    { ...fB, quantity: "5" },
  ],
  ...extra,
});

test("preview: flattened items [fridge] / [Bodega, fridge] per row; no movements or ids", () => {
  const r = normalizeRefillResult(mixedResult(true), mixedRows, true);
  assert.deepEqual(r.items.map((i) => i.id), ["salon_fa", "salon_sb", "salon_fb"]);
  assert.throws(() =>
    normalizeRefillResult({ ...mixedResult(true), items: [{ ...sB }, { ...fA }, { ...fB }] }, mixedRows, true),
  );
  assert.throws(() => normalizeRefillResult(mixedResult(true, { transfer_ids: ["t"] }), mixedRows, true));
});

test("commit: [fridge_count] or count/out/in per row; transfer_ids only for transfers, omitted if none", () => {
  const movements = [
    move("fridge_count", "salon_fa"),
    move("fridge_count", "salon_fb"),
    move("transfer_out", "salon_sb"),
    move("transfer_in", "salon_fb"),
  ];
  const r = normalizeRefillResult(mixedResult(false, { transfer_ids: ["t-b"], movements }), mixedRows, false);
  assert.deepEqual(r.transfer_ids, ["t-b"]);
  assert.deepEqual(confirmedItems("refill", r).map((i) => [i.id, i.quantity]), [
    ["salon_fa", "0"],
    ["salon_sb", "6"],
    ["salon_fb", "5"],
  ]);
  // A transfer id per row (old shape) is wrong for count-only rows.
  assert.throws(() =>
    normalizeRefillResult(mixedResult(false, { transfer_ids: ["t-a", "t-b"], movements }), mixedRows, false),
  );
  // Movement order must follow input order.
  assert.throws(() =>
    normalizeRefillResult(
      mixedResult(false, { transfer_ids: ["t-b"], movements: [movements[1], movements[0], ...movements.slice(2)] }),
      mixedRows,
      false,
    ),
  );
  // Pure counts: transfer_ids omitted entirely.
  const onlyCount = [mixedRows[0]];
  const pure = normalizeRefillResult(
    {
      replayed: false,
      counts: [count(fA, "0", false)],
      items: [{ ...fA, quantity: "0" }],
      movements: [move("fridge_count", "salon_fa")],
    },
    onlyCount,
    false,
  );
  assert.deepEqual(pure.transfer_ids, []);
  assert.throws(() =>
    normalizeRefillResult(
      { replayed: false, counts: [count(fA, "0", false)], items: [{ ...fA, quantity: "0" }], movements: [] },
      onlyCount,
      false,
    ),
  );
});

test("pending: count-only rows survive reload; extra keys or mixed shapes are refused", () => {
  const map = new Map<string, string>();
  const s = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  const pending = { kind: "refill" as const, payload: { request_id: "same", rows: mixedRows } };
  writePending(s, "u", pending);
  assert.deepEqual(readPending(s, "u"), pending);
  const tamper = (rows: unknown) => {
    map.set("deriva:salon-stock:pending:u", JSON.stringify({ kind: "refill", payload: { request_id: "same", rows } }));
    return readPending(s, "u");
  };
  assert.equal(tamper([{ ...mixedRows[0], quantity: "1" }]), null);
  assert.equal(tamper([{ ...mixedRows[0], source_item_id: "salon_sa" }]), null);
  assert.equal(tamper([{ ...mixedRows[0], count_only: false }]), null);
  assert.equal(tamper([mixedRows[0], mixedRows[0]]), null);
  assert.equal(tamper([{ ...mixedRows[0], before_quantity: "-1" }]), null);
  assert.notEqual(tamper([mixedRows[0]]), null);
});

test("editor: unlinked items countable with no refill input; review shows count-only lanes", () => {
  const html = renderToStaticMarkup(
    createElement(RefillEditor, {
      lines,
      drafts: { salon_fu: { before: "3", quantity: "" } },
      query: "",
      locked: false,
      canConfirmLinks: false,
      onQuery: () => {},
      onChange: () => {},
      onReview: () => {},
    }),
  );
  // Three Quedan inputs, two Traes inputs (unlinked has none).
  assert.equal((html.match(/>Quedan</g) ?? []).length, 3);
  assert.equal((html.match(/<input[^>]*value="3"/g) ?? []).length, 1);
  assert.equal((html.match(/>No se repone</g) ?? []).length, 1);
  assert.ok(html.includes("1 de 3 contados"));
  assert.ok(!html.includes('role="alert"'));
  const preview = normalizeRefillResult(mixedResult(true), mixedRows, true);
  const review = renderToStaticMarkup(
    createElement(RefillReview, {
      rows: mixedRows,
      counts: preview.counts,
      items: preview.items,
      sourcesBefore: new Map([["salon_sb", "10"]]),
      locked: false,
      busy: false,
      onBack: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(review.includes("Agua") && review.includes("Berries"));
  assert.ok(review.includes("+4"));
  assert.ok(review.includes("10 → 6"));
  assert.ok(review.includes(">Confirmar 2 productos<"));
  const pure = renderToStaticMarkup(
    createElement(RefillReview, {
      rows: [mixedRows[0]],
      counts: [preview.counts[0]],
      items: [preview.items[0]],
      sourcesBefore: new Map(),
      locked: false,
      busy: false,
      onBack: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(pure.includes(">Guardar conteo<"));
  assert.ok(pure.includes("Bodega y Limpieza no se tocan"));
});

test("editor: Quedan shows the last registered balance as a reference, never as a value", () => {
  const items = lines.map((l) => l.destination);
  const render = (drafts: Record<string, { before: string; quantity: string }>, override?: Partial<SalonItem>) =>
    renderToStaticMarkup(
      createElement(RefillEditor, {
        lines: lines.map((l, i) =>
          i === 0 && override ? { ...l, destination: { ...l.destination, ...override } } : l,
        ),
        drafts,
        query: "",
        locked: false,
        canConfirmLinks: false,
        onQuery: () => {},
        onChange: () => {},
        onReview: () => {},
      }),
    );
  const first = items[0];
  // Initial: every Quedan input is empty; a Reg. tag per row; nothing counted.
  const initial = render({});
  assert.equal((html(initial).inputs.filter((v) => v !== "")).length, 0);
  assert.equal((initial.match(/class="salon-refill-reg"/g) ?? []).length, lines.length);
  assert.ok(initial.includes("0 de 3 contados"));
  assert.ok(initial.includes(`Reg. ${first.quantity!.replace(".", ",")}`));
  // Tag is hidden from AT; description is linked instead and is not part of the label.
  assert.ok(/<span class="salon-refill-reg" aria-hidden="true">/.test(initial));
  assert.ok(initial.includes(`aria-describedby="refill-reg-${first.id}"`));
  assert.ok(initial.includes(`id="refill-reg-${first.id}"`));
  assert.ok(initial.includes("Anota lo que cuentas ahora."));
  // Typed: value is the typed count; the reference stays.
  const typed = render({ [first.id]: { before: "2", quantity: "" } });
  assert.ok(typed.includes('value="2"'));
  assert.ok(typed.includes(`Reg. ${first.quantity!.replace(".", ",")}`));
  // 0 registered stays 0; null registered stays unknown.
  const zero = render({}, { quantity: "0" });
  assert.ok(zero.includes("Reg. 0<"));
  assert.ok(zero.includes("Último registro: 0"));
  const unknown = render({}, { quantity: null });
  assert.ok(unknown.includes("Reg. —<"));
  assert.ok(unknown.includes("Sin registro anterior."));
  // Invalid count keeps both the reference and the error in the description.
  const bad = render({ [first.id]: { before: "x", quantity: "" } });
  assert.ok(bad.includes(`aria-describedby="refill-reg-${first.id} refill-error-${first.id}"`));
});

test("Reg. reference never becomes a count: untouched rows build nothing, partial builds only typed", () => {
  const { rows } = buildRefillRows({}, lines);
  assert.equal(rows.length, 0);
  const partial = buildRefillRows({ [lines[0].destination.id]: { before: "0", quantity: "" } }, lines);
  assert.equal(partial.rows.length, 1);
  assert.equal(partial.rows[0].before_quantity, "0");
});

function html(markup: string) {
  return { inputs: [...markup.matchAll(/<input[^>]*class="salon-input salon-count-input"[^>]*value="([^"]*)"/g)].map((m) => m[1]) };
}
