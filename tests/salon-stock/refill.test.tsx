import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import {
  RefillEditor,
  RefillReview,
} from "../../app/(admin)/stock-salon/_components/SalonOperations";
import {
  buildRefillRows,
  checkRefill,
  confirmedItems,
  normalizeRefillResult,
  refillLines,
  unlinkedFridgeItems,
  type RefillRow,
  type StockObservation,
} from "../../src/salon-stock/operations";
import { readPending, writePending } from "../../src/salon-stock/pending";
import { POST as refillPOST } from "../../app/api/salon-stock/refills/route";
import { POST as refillPreviewPOST } from "../../app/api/salon-stock/refills/preview/route";
import type { Location, Movement, SalonItem } from "../../src/salon-stock/types";

const item = (
  id: string,
  location: Location,
  name: string,
  quantity: string | null,
  unit: string | null = "unidades",
  revision = 2,
): SalonItem => ({
  id,
  name,
  location,
  category: "bebidas",
  category_label: "Bebidas",
  category_is_inferred: false,
  quantity,
  unit,
  package_note: "",
  source_markers: [],
  source_notes: [],
  source_line: "",
  source_row_id: "test",
  source_section: "BEBIDAS",
  observation: { observed_at: null, date: null, period: null, precision: "unknown", source: null },
  revision,
  updated_at: "2026-12-14T18:00:00Z",
});
const fridgeCoke = item("salon_fc", "fridge", "Coca-Cola Zero", "10", "latas", 4);
const storeCoke = item("salon_sc", "storage", "Coca-Cola Zero", "24", "latas", 7);
const fridgeTonic = item("salon_ft", "fridge", "Tónica", "6");
const storeTonic = item("salon_st", "storage", "Tónica", "16");
const fridgeGinger = item("salon_fg", "fridge", "Ginger Ale", "3");
const items = [fridgeCoke, storeCoke, fridgeTonic, storeTonic, fridgeGinger];
const links = [
  { source_item_id: "salon_sc", destination_item_id: "salon_fc" },
  { source_item_id: "salon_st", destination_item_id: "salon_ft" },
];
const lines = refillLines(items, links);
const coke = lines.find((l) => l.destination.id === "salon_fc")!;

test("refill lines: every fridge item; unlinked ones carry no source (count only)", () => {
  assert.deepEqual(
    lines.map((l) => [l.destination.id, l.source?.id ?? null]),
    [
      ["salon_fc", "salon_sc"],
      ["salon_fg", null],
      ["salon_ft", "salon_st"],
    ],
  );
  assert.deepEqual(unlinkedFridgeItems(items, links).map((i) => i.id), ["salon_fg"]);
});

test("refill check: blank is untouched, count alone is valid, refill needs count + Bodega", () => {
  assert.deepEqual(checkRefill(coke), { state: "empty" });
  assert.deepEqual(checkRefill(coke, { before: "", quantity: "" }), { state: "empty" });
  assert.deepEqual(checkRefill(coke, { before: "3", quantity: "" }), { state: "count", before: "3" });
  assert.deepEqual(checkRefill(coke, { before: "0", quantity: "0" }), { state: "count", before: "0" });
  assert.equal(checkRefill(coke, { before: "", quantity: "0" }).state, "missing_before");
  const ginger = lines.find((l) => l.destination.id === "salon_fg")!;
  assert.deepEqual(checkRefill(ginger, { before: "2", quantity: "" }), { state: "count", before: "2" });
  assert.equal(checkRefill(ginger, { before: "2", quantity: "1" }).state, "no_source");
  assert.equal(checkRefill(coke, { before: "", quantity: "6" }).state, "missing_before");
  assert.equal(checkRefill(coke, { before: "x", quantity: "6" }).state, "invalid_before");
  assert.equal(checkRefill(coke, { before: "3", quantity: "-1" }).state, "invalid_quantity");
  assert.deepEqual(checkRefill(coke, { before: "3", quantity: "6" }), {
    state: "ok",
    before: "3",
    quantity: "6",
    fridgeAfter: "9",
    sourceAfter: "18",
  });
  assert.equal(checkRefill(coke, { before: "0", quantity: "24" }).state, "ok");
  assert.deepEqual(checkRefill(coke, { before: "0", quantity: "25" }), {
    state: "insufficient",
    available: "24",
  });
  assert.equal(
    checkRefill({ ...coke, source: { ...storeCoke, quantity: null } }, { before: "1", quantity: "1" })
      .state,
    "unknown_source",
  );
});

test("refill rows carry both revisions, before and quantity for touched lines only", () => {
  const { rows, issues, overLimit } = buildRefillRows(
    { salon_fc: { before: "3", quantity: "6" }, salon_ft: { before: "", quantity: "" } },
    lines,
  );
  assert.deepEqual(rows, [
    {
      source_item_id: "salon_sc",
      destination_item_id: "salon_fc",
      expected_source_revision: 7,
      expected_destination_revision: 4,
      before_quantity: "3",
      quantity: "6",
    },
  ]);
  assert.deepEqual(issues, []);
  assert.equal(overLimit, false);
  assert.deepEqual(
    buildRefillRows({ salon_ft: { before: "", quantity: "2" } }, lines).issues,
    ["salon_ft"],
  );
  // One Bodega item feeding two fridge rows would repeat an item: blocked.
  const twin = item("salon_fc2", "fridge", "Coca-Cola Zero 2", "1", "latas");
  const shared = refillLines([...items, twin], [
    ...links,
    { source_item_id: "salon_sc", destination_item_id: "salon_fc2" },
  ]);
  const dup = buildRefillRows(
    { salon_fc: { before: "1", quantity: "1" }, salon_fc2: { before: "1", quantity: "1" } },
    shared,
  );
  assert.equal(dup.rows.length, 1);
  assert.equal(dup.issues.length, 1);
  // More than 50 rows is flagged.
  const many = Array.from({ length: 51 }, (_, i) => ({
    destination: item(`salon_f${i}`, "fridge", `F${i}`, "1"),
    source: item(`salon_s${i}`, "storage", `S${i}`, "9"),
  }));
  const drafts = Object.fromEntries(
    many.map((l) => [l.destination.id, { before: "0", quantity: "1" }]),
  );
  assert.equal(buildRefillRows(drafts, many).overLimit, true);
});

const row: RefillRow = {
  source_item_id: "salon_sc",
  destination_item_id: "salon_fc",
  expected_source_revision: 7,
  expected_destination_revision: 4,
  before_quantity: "3",
  quantity: "6",
};
const obs = (id: string, quantity: string, at: string, can_correct = true): StockObservation => ({
  id,
  item_id: "salon_fc",
  quantity,
  observed_at: at,
  revision: 5,
  can_correct,
});
const prev = obs("o-prev", "10", "2026-12-14T10:00:00Z");
const move = (kind: Movement["kind"], item_id: string): Movement => ({
  id: `m-${kind}`,
  sequence: 1,
  item_id,
  item_name: "Coca-Cola Zero",
  location: item_id === "salon_sc" ? "storage" : "fridge",
  unit: "latas",
  kind,
  mode: "set",
  amount: "6",
  before: "3",
  after: "9",
  revision: 5,
  taker: null,
  actor: "staff",
  reason: "",
  created_at: "2026-12-14T18:00:00Z",
});
const result = (preview: boolean, extra: Record<string, unknown> = {}) => ({
  replayed: false,
  counts: [
    {
      item: { ...fridgeCoke, quantity: "3", revision: 5 },
      observation: obs(preview ? "" : "o-new", "3", "2026-12-14T18:00:00Z", !preview),
      previous_observation: prev,
      movements: [],
      net_out: "7",
      status: "ok",
    },
  ],
  items: [
    { ...storeCoke, quantity: "18", revision: 8 },
    { ...fridgeCoke, quantity: "9", revision: 6 },
  ],
  ...extra,
});

test("refill preview: positional, blank observation ids, no movements or transfer ids", () => {
  const r = normalizeRefillResult(result(true), [row], true);
  assert.equal(r.counts[0].net_out, "7");
  assert.equal(r.items[1].quantity, "9");
  assert.throws(() =>
    normalizeRefillResult(result(true, { transfer_ids: ["t1"] }), [row], true),
  );
  assert.throws(() =>
    normalizeRefillResult(
      result(true, { movements: [move("fridge_count", "salon_fc")] }),
      [row],
      true,
    ),
  );
  const swapped = result(true);
  swapped.items.reverse();
  assert.throws(() => normalizeRefillResult(swapped, [row], true));
  const withId = result(true);
  withId.counts[0].observation = obs("o-x", "3", "2026-12-14T18:00:00Z", false);
  assert.throws(() => normalizeRefillResult(withId, [row], true));
});

test("refill commit: one transfer id and a count/out/in triple per row", () => {
  const triple = [
    move("fridge_count", "salon_fc"),
    move("transfer_out", "salon_sc"),
    move("transfer_in", "salon_fc"),
  ];
  const r = normalizeRefillResult(
    result(false, { transfer_ids: ["t-1"], movements: triple }),
    [row],
    false,
  );
  assert.deepEqual(r.transfer_ids, ["t-1"]);
  assert.throws(() => normalizeRefillResult(result(false, { movements: triple }), [row], false));
  assert.throws(() =>
    normalizeRefillResult(
      result(false, { transfer_ids: ["t-1"], movements: [triple[1], triple[0], triple[2]] }),
      [row],
      false,
    ),
  );
});

test("pending refill survives reload exactly; tampered rows are refused", () => {
  const map = new Map<string, string>();
  const s = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  const pending = { kind: "refill" as const, payload: { request_id: "same-id", rows: [row] } };
  writePending(s, "u", pending);
  assert.deepEqual(readPending(s, "u"), pending);
  const tamper = (rows: unknown) => {
    map.set(
      "deriva:salon-stock:pending:u",
      JSON.stringify({ kind: "refill", payload: { request_id: "same-id", rows } }),
    );
    return readPending(s, "u");
  };
  assert.equal(tamper([]), null);
  assert.equal(tamper([{ ...row, quantity: "0" }]), null);
  assert.equal(tamper([{ ...row, before_quantity: "-1" }]), null);
  assert.equal(tamper([row, { ...row, destination_item_id: "salon_ft" }]), null);
  assert.equal(tamper(Array.from({ length: 51 }, () => row)), null);
  assert.notEqual(tamper([{ ...row, before_quantity: "0" }]), null);
});

test("refill proxies require caller auth and forward exact bodies", async () => {
  const old = globalThis.fetch;
  try {
    for (const [handler, path, upstream] of [
      [refillPOST, "refills", "/admin/salon-stock/refills"],
      [refillPreviewPOST, "refills/preview", "/admin/salon-stock/refills/preview"],
    ] as const) {
      let url = "",
        body = "";
      globalThis.fetch = async (u, init) => {
        url = String(u);
        body = String(init?.body);
        return Response.json({ replayed: false }, { status: 200 });
      };
      const res = await handler(
        new NextRequest(`http://localhost/api/salon-stock/${path}`, {
          method: "POST",
          headers: { authorization: "Bearer caller" },
          body: '{"request_id":"same"}',
        }),
      );
      assert.equal(res.status, 200, path);
      assert.ok(url.endsWith(upstream), `${path} → ${url}`);
      assert.equal(body, '{"request_id":"same"}');
      const anon = await handler(
        new NextRequest(`http://localhost/api/salon-stock/${path}`, {
          method: "POST",
          body: '{"request_id":"same"}',
        }),
      );
      assert.equal(anon.status, 401, path);
    }
  } finally {
    globalThis.fetch = old;
  }
});

test("refill editor: saved defaults (not counted), Bodega availability, fridge after, unlinked hint", () => {
  const render = (drafts = {}, canConfirmLinks = false) =>
    renderToStaticMarkup(
      createElement(RefillEditor, {
        lines,
        drafts,
        query: "",
        locked: false,
        canConfirmLinks,
        onQuery: () => {},
        onChange: () => {},
        onReview: () => {},
      }),
    );
  const blank = render();
  assert.ok(blank.includes(">Quedan<"));
  assert.ok(blank.includes("Traes de Bodega"));
  assert.ok(blank.includes("En Bodega: 24 latas"));
  // Quedan starts on the saved balance, muted, and nothing counts yet.
  assert.ok(/class="salon-input salon-count-input is-saved"[^>]*value="\d/.test(blank), "saved default shown");
  assert.ok(blank.includes("Cuenta al menos un producto"));
  assert.ok(blank.includes("0 de 3 contados"));
  assert.ok(blank.includes("Sin vínculo con Bodega · solo conteo"));
  assert.ok(blank.includes("No se repone"));
  assert.ok(blank.includes("1 producto no tiene artículo de Bodega confirmado"));
  assert.ok(blank.includes("Pídele a un encargado que los vincule"));
  assert.ok(!blank.includes("Vincular con"));
  const manager = render({}, true);
  assert.ok(manager.includes("Vincúlalos desde «Vínculos pendientes»"));
  assert.ok(!manager.includes("Vincular con") && !manager.includes("Confirmar vínculo"));
  const filled = render({ salon_fc: { before: "3", quantity: "6" } });
  assert.ok(filled.includes(">9<"));
  assert.ok(filled.includes("Revisar 1 producto"));
  assert.ok(filled.includes("1 de 3 contados"));
  assert.ok(filled.includes("1 con reposición"));
  const short = render({ salon_fc: { before: "3", quantity: "30" } });
  assert.ok(short.includes("Bodega tiene 24; pediste 30."));
  assert.ok(short.includes("Usar 24"));
  const countOnly = render({ salon_fc: { before: "3", quantity: "" }, salon_fg: { before: "0", quantity: "" } });
  assert.ok(countOnly.includes("Revisar 2 productos"));
  assert.ok(countOnly.includes("Sin reposición"));
  assert.ok(!countOnly.includes('role="alert"'));
  // Cleared Quedan + refill: asks for the count, never reapplies the saved amount.
  const noCount = render({ salon_fc: { before: "", quantity: "6" } });
  assert.ok(noCount.includes("Anota cuántas quedan (0 si no queda ninguna) para poder reponer."));
});

test("refill review: fridge final, Bodega before→after, observed outflow (never sales)", () => {
  const preview = normalizeRefillResult(result(true), [row], true);
  const html = renderToStaticMarkup(
    createElement(RefillReview, {
      rows: [row],
      counts: preview.counts,
      items: preview.items,
      sourcesBefore: new Map([["salon_sc", "24"]]),
      locked: false,
      busy: false,
      onBack: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(html.includes("Coca-Cola Zero"));
  assert.ok(html.includes("+6"));
  assert.ok(html.includes(">9<"));
  assert.ok(html.includes("24 → <!-- -->18") || html.includes("24 → 18"));
  assert.ok(html.includes(">7<"));
  assert.ok(html.includes("Último conteo 10"));
  assert.ok(html.includes("No son ventas."));
  assert.equal((html.match(/venta/gi) ?? []).length, 1);
  assert.ok(html.includes(">Confirmar 1 producto<"));
  const noBase = renderToStaticMarkup(
    createElement(RefillReview, {
      rows: [row],
      counts: [{ ...preview.counts[0], previous_observation: null, net_out: null, status: "no_baseline" }],
      items: preview.items,
      sourcesBefore: new Map([["salon_sc", "24"]]),
      locked: false,
      busy: false,
      onBack: () => {},
      onConfirm: () => {},
    }),
  );
  assert.ok(noBase.includes(">Sin base<"));
  assert.ok(noBase.includes("Primer conteo"));
});

test("refresh-failure fallback installs only final refill items, never the pre-refill count", () => {
  const triple = [
    move("fridge_count", "salon_fc"),
    move("transfer_out", "salon_sc"),
    move("transfer_in", "salon_fc"),
  ];
  for (const replayed of [false, true]) {
    const r = normalizeRefillResult(
      result(false, { replayed, transfer_ids: ["t-1"], movements: triple }),
      [row],
      false,
    );
    const installed = confirmedItems("refill", r);
    assert.deepEqual(
      installed.map((i) => [i.id, i.quantity]),
      [
        ["salon_sc", "18"],
        ["salon_fc", "9"],
      ],
    );
    // Last write per id wins in install(): the fridge must end at the final 9.
    const last = new Map(installed.map((i) => [i.id, i.quantity]));
    assert.equal(last.get("salon_fc"), "9");
  }
  // Counts still install their observed item.
  const counted = confirmedItems("count", {
    ...normalizeRefillResult(result(true), [row], true),
    items: [],
  });
  assert.deepEqual(counted.map((i) => i.quantity), ["3"]);
});
