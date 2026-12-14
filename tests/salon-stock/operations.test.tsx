import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { SalonWorkspace } from "../../app/(admin)/stock-salon/_components/SalonWorkspace";
import {
  CountReview,
  TransferEditor,
} from "../../app/(admin)/stock-salon/_components/SalonOperations";
import {
  buildCountRows,
  checkTransfer,
  latestObservations,
  linkCandidates,
  normalizeOperationResult,
  normalizeOperations,
  type OperationsSnapshot,
  type StockObservation,
} from "../../src/salon-stock/operations";
import {
  readPending,
  writePending,
  recoveryDecision,
} from "../../src/salon-stock/pending";
import { GET as operationsGET } from "../../app/api/salon-stock/operations/route";
import { POST as countsPOST } from "../../app/api/salon-stock/counts/route";
import { POST as previewPOST } from "../../app/api/salon-stock/counts/preview/route";
import { POST as correctionsPOST } from "../../app/api/salon-stock/count-corrections/route";
import { POST as linksPOST } from "../../app/api/salon-stock/links/route";
import { POST as transfersPOST } from "../../app/api/salon-stock/transfers/route";
import { POST as receiptsPOST } from "../../app/api/salon-stock/supply-receipts/route";
import {
  EXPECTED_WITHDRAWAL_TAKERS,
  type Location,
  type SalonItem,
  type Snapshot,
} from "../../src/salon-stock/types";

const item = (
  id: string,
  location: Location,
  name: string,
  quantity: string | null,
  unit: string | null = "unidades",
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
  observation: {
    observed_at: null,
    date: null,
    period: null,
    precision: "unknown",
    source: null,
  },
  revision: 2,
  updated_at: "2026-12-12T18:00:00Z",
});
const fridgeWater = item("salon_fw", "fridge", "Agua sin gas", "8");
const storeWater = item("salon_sw", "storage", "Agua sin gas", "24");
const storeGinger = item("salon_sg", "storage", "Ginger Ale", "2", "cajas");
const fridgeGinger = item("salon_fg", "fridge", "Ginger Ale", "6");
const items = [fridgeWater, storeWater, storeGinger, fridgeGinger];
const obs = (
  id: string,
  item_id: string,
  quantity: string,
  at: string,
  can_correct = true,
): StockObservation => ({
  id,
  item_id,
  quantity,
  observed_at: at,
  revision: 2,
  can_correct,
});
const ops = (over: Partial<OperationsSnapshot> = {}): OperationsSnapshot => ({
  items,
  links: [],
  observations: [],
  can_confirm_links: false,
  ...over,
});
const snapshot: Snapshot = {
  items,
  now: "2026-12-12T18:00:00Z",
  withdrawal_takers: [...EXPECTED_WITHDRAWAL_TAKERS],
};

test("operations snapshot normalizes and fails closed on malformed links/observations", () => {
  const ok = normalizeOperations({
    items,
    links: [{ source_item_id: "salon_sw", destination_item_id: "salon_fw" }],
    observations: [obs("o1", "salon_fw", "8", "2026-12-12T10:00:00Z")],
    can_confirm_links: true,
  });
  assert.equal(ok.links.length, 1);
  assert.equal(ok.can_confirm_links, true);
  assert.throws(() =>
    normalizeOperations({ items, links: [{}], observations: [], can_confirm_links: false }),
  );
  assert.throws(() =>
    normalizeOperations({
      items,
      links: [],
      observations: [{ ...obs("o1", "salon_fw", "x", "2026-12-12T10:00:00Z") }],
      can_confirm_links: false,
    }),
  );
});

test("count preview may carry empty observation ids but never a replay; status agrees with net_out", () => {
  const count = (status: string, prev: StockObservation | null, net: string | null) => ({
    item: fridgeWater,
    observation: obs("", "salon_fw", "5", "2026-12-12T18:00:00Z", false),
    previous_observation: prev,
    movements: [],
    net_out: net,
    status,
  });
  const prev = obs("o1", "salon_fw", "8", "2026-12-12T10:00:00Z");
  const r = normalizeOperationResult(
    { replayed: false, counts: [count("ok", prev, "3")] },
    true,
  );
  assert.equal(r.counts[0].net_out, "3");
  assert.throws(() =>
    normalizeOperationResult({ replayed: true, counts: [count("ok", prev, "3")] }, true),
  );
  assert.throws(() =>
    normalizeOperationResult({ replayed: false, counts: [count("ok", null, "3")] }, true),
  );
  assert.throws(() =>
    normalizeOperationResult({ replayed: false, counts: [count("ok", prev, "-1")] }, true),
  );
  assert.equal(
    normalizeOperationResult(
      { replayed: false, counts: [count("no_baseline", null, null)] },
      true,
    ).counts[0].status,
    "no_baseline",
  );
  // A saved count needs a real observation id.
  assert.throws(() =>
    normalizeOperationResult({ replayed: false, counts: [count("ok", prev, "3")] }),
  );
});

test("blind count rows: blank is not counted, zero is, fridge only, invalid reported", () => {
  const { rows, invalid } = buildCountRows(
    { salon_fw: "0", salon_fg: " ", salon_sw: "4", bogus: "1" },
    items,
  );
  assert.deepEqual(rows, [
    { item_id: "salon_fw", quantity: "0", expected_revision: 2 },
  ]);
  assert.deepEqual(invalid, []);
  assert.deepEqual(buildCountRows({ salon_fg: "1,5.2" }, items).invalid, [
    "salon_fg",
  ]);
});

test("refill pre-check: insufficient shows availability, unknown source blocks, after-balances add up", () => {
  assert.deepEqual(checkTransfer(storeWater, fridgeWater, "30"), {
    ok: false,
    reason: "insufficient",
    available: "24",
  });
  assert.equal(
    (checkTransfer({ ...storeWater, quantity: null }, fridgeWater, "1") as {
      reason: string;
    }).reason,
    "unknown_source",
  );
  assert.deepEqual(checkTransfer(storeWater, fridgeWater, "6"), {
    ok: true,
    quantity: "6",
    sourceAfter: "18",
    destinationAfter: "14",
  });
  assert.equal(checkTransfer(storeWater, fridgeWater, "0").ok, false);
});

test("link candidates are display-only and flag unit mismatch like the backend", () => {
  const water = linkCandidates(storeWater, items, []);
  assert.equal(water[0].item.id, "salon_fw");
  assert.equal(water[0].unitsMatch, true);
  const ginger = linkCandidates(storeGinger, items, []);
  assert.equal(ginger[0].item.id, "salon_fg");
  assert.equal(ginger[0].unitsMatch, false);
  assert.deepEqual(
    linkCandidates(storeWater, items, [
      { source_item_id: "salon_sw", destination_item_id: "salon_fw" },
    ]),
    [],
  );
});

test("latest observation per item wins regardless of list order", () => {
  const m = latestObservations([
    obs("a", "salon_fw", "3", "2026-12-11T10:00:00Z"),
    obs("b", "salon_fw", "5", "2026-12-12T10:00:00Z"),
  ]);
  assert.equal(m.get("salon_fw")?.id, "b");
});

test("pending operations survive reload exactly and reject tampered payloads", () => {
  const map = new Map<string, string>();
  const s = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  const transfer = {
    kind: "transfer" as const,
    payload: {
      request_id: "same-id",
      source_item_id: "salon_sw",
      destination_item_id: "salon_fw",
      quantity: "6",
      expected_source_revision: 2,
      expected_destination_revision: 2,
    },
  };
  writePending(s, "u", transfer);
  assert.deepEqual(readPending(s, "u"), transfer);
  const count = {
    kind: "count" as const,
    payload: {
      request_id: "count-id",
      rows: [{ item_id: "salon_fw", quantity: "0", expected_revision: 2 }],
    },
  };
  writePending(s, "u", count);
  assert.deepEqual(readPending(s, "u"), count);
  map.set(
    "deriva:salon-stock:pending:u",
    JSON.stringify({ ...transfer, payload: { ...transfer.payload, quantity: "lots" } }),
  );
  assert.equal(readPending(s, "u"), null);
});

test("structured refusals release the request; uncertain delivery keeps the exact one", () => {
  for (const code of [
    "idempotency_mismatch",
    "link_required",
    "unit_mismatch",
    "quantity_unknown",
    "operation_forbidden",
  ])
    assert.equal(
      recoveryDecision(true, { status: 409, ambiguous: false, code }).keepRequest,
      false,
    );
  assert.equal(
    recoveryDecision(true, {
      status: 409,
      ambiguous: false,
      code: "revision_conflict",
      validItem: true,
    }).keepRequest,
    false,
  );
  assert.equal(recoveryDecision(true, { status: null, ambiguous: true }).keepRequest, true);
  assert.equal(recoveryDecision(true, { status: 502, ambiguous: false }).keepRequest, true);
});

test("operation proxies require caller auth and forward exact bodies to their salon paths", async () => {
  const r = await operationsGET(
    new NextRequest("http://localhost/api/salon-stock/operations"),
  );
  assert.equal(r.status, 401);
  const old = globalThis.fetch;
  const routes = [
    [countsPOST, "counts", "/admin/salon-stock/counts"],
    [previewPOST, "counts/preview", "/admin/salon-stock/counts/preview"],
    [correctionsPOST, "count-corrections", "/admin/salon-stock/count-corrections"],
    [linksPOST, "links", "/admin/salon-stock/links"],
    [transfersPOST, "transfers", "/admin/salon-stock/transfers"],
    [receiptsPOST, "supply-receipts", "/admin/salon-stock/supply-receipts"],
  ] as const;
  try {
    for (const [handler, path, upstream] of routes) {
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
      assert.match(res.headers.get("cache-control") ?? "", /no-store/);
    }
  } finally {
    globalThis.fetch = old;
  }
});

test("fridge with operations: count + refill actions, Detalle rows, still no Registrar retiro", () => {
  const html = renderToStaticMarkup(
    createElement(SalonWorkspace, {
      initialSnapshot: snapshot,
      initialLocation: "fridge",
      initialOperations: ops({
        observations: [obs("o1", "salon_fw", "8", "2026-12-12T10:00:00Z")],
      }),
    }),
  );
  assert.ok(html.includes(">Contar refrigerador<"));
  assert.ok(html.includes(">Reponer desde Bodega<"));
  assert.ok(html.includes(">Detalle<"));
  assert.ok(html.includes("Contado "));
  assert.ok(html.includes("Sin conteo de refrigerador"));
  assert.ok(!html.includes(">Registrar retiro<"));
  assert.ok(!html.includes(">Ingreso de proveedor<"));
});

test("legacy backend (no operations) keeps the legacy views untouched", () => {
  for (const loc of ["fridge", "storage"] as const) {
    const html = renderToStaticMarkup(
      createElement(SalonWorkspace, {
        initialSnapshot: snapshot,
        initialLocation: loc,
      }),
    );
    assert.ok(!html.includes("Contar refrigerador"));
    assert.ok(!html.includes("Ingreso de proveedor"));
    assert.ok(!html.includes("Reponer desde Bodega"));
    assert.ok(!html.includes("Reponer refrigerador"));
    assert.ok(html.includes(">Conteo<"));
  }
});

test("storage with operations offers supplier receipt, fridge refill and cleaning transfer beside withdrawal", () => {
  const html = renderToStaticMarkup(
    createElement(SalonWorkspace, {
      initialSnapshot: snapshot,
      initialLocation: "storage",
      initialOperations: ops(),
    }),
  );
  assert.equal((html.match(/>Registrar retiro</g) ?? []).length, 1);
  assert.ok(html.includes(">Ingreso de proveedor<"));
  assert.ok(html.includes(">Reponer refrigerador<"));
  assert.ok(html.includes(">Reponer Limpieza<"));
});

test("count review shows lanes, chips and the discrepancy exception", () => {
  const prev = obs("o1", "salon_fw", "8", "2026-12-12T10:00:00Z");
  const html = renderToStaticMarkup(
    createElement(CountReview, {
      counts: [
        {
          item: fridgeWater,
          observation: obs("", "salon_fw", "10", "2026-12-12T18:00:00Z", false),
          previous_observation: prev,
          movements: [],
          net_out: "-2",
          status: "discrepancy",
        },
        {
          item: fridgeGinger,
          observation: obs("", "salon_fg", "6", "2026-12-12T18:00:00Z", false),
          previous_observation: null,
          movements: [],
          net_out: null,
          status: "no_baseline",
        },
      ],
      locked: false,
      busy: false,
      onBack: () => {},
      onSave: () => {},
    }),
  );
  assert.ok(html.includes("1 diferencia por revisar"));
  assert.ok(html.includes(">Diferencia<"));
  assert.ok(html.includes(">Sin base<"));
  assert.ok(html.includes("Hay 2 más de lo esperado."));
  assert.ok(html.includes("Guardar 2 conteos"));
});

test("cleaning transfer: staff get static guidance, managers a gated link button disabled on unit mismatch", () => {
  const storeClean = item("salon_sc", "storage", "Detergente Lavaloza", "12", "litros");
  const cleanClean = item("salon_cc", "cleaning", "Detergente Lavaloza", "2", "litros");
  const storeBleach = item("salon_sb", "storage", "Cloro Tradicional", "4", "bidones");
  const cleanBleach = item("salon_cb", "cleaning", "Cloro Tradicional", "1", "litros");
  const all = [...items, storeClean, cleanClean, storeBleach, cleanBleach];
  const render = (
    canConfirm: boolean,
    sourceId: string,
    links: OperationsSnapshot["links"] = [],
    quantity = "",
  ) =>
    renderToStaticMarkup(
      createElement(TransferEditor, {
        draft: { sourceId, destinationId: "", quantity },
        items: all,
        operations: ops({ items: all, can_confirm_links: canConfirm, links }),
        locked: false,
        onChange: () => {},
        onSubmit: () => {},
        onConfirmLink: () => {},
      }),
    );
  assert.ok(render(true, "salon_sb").includes("No se pueden vincular: Bodega lo cuenta en bidones"));
  assert.ok(render(true, "salon_sb").includes("Unidades distintas: no se puede vincular"));
  const staff = render(false, "salon_sc");
  assert.ok(staff.includes("Pídele a un encargado"));
  assert.ok(!staff.includes("Confirmar vínculo"));
  assert.ok(render(true, "salon_sc").includes(">Confirmar vínculo<"));
  const linked = render(
    false,
    "salon_sc",
    [{ source_item_id: "salon_sc", destination_item_id: "salon_cc" }],
    "30",
  );
  assert.ok(linked.includes("Usar 12"));
  // A fridge product never moves through /transfers: it points to the refill flow.
  const fridge = render(true, "salon_sw", [
    { source_item_id: "salon_sw", destination_item_id: "salon_fw" },
  ]);
  assert.ok(fridge.includes("Este artículo va al refrigerador"));
  assert.ok(!fridge.includes("transfer-quantity"));
  assert.ok(!render(true, "salon_sw").includes("salon_fw"));
});
