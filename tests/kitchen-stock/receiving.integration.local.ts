// Kitchen receiving end-to-end through the Next BFF against a REAL local API.
// LOCAL ONLY — synthetic data on an isolated, disposable PostgreSQL database:
//   backend  (DERIVA_STORE=postgres, static local tokens) → BACKEND, default http://127.0.0.1:8094
//   Next dev (INTERNAL_API_BASE_URL=BACKEND)               → BASE,    default http://127.0.0.1:3108
// The seeded staff profile is re-roled to kitchen_stock in that throwaway DB.
// Payloads are built with the same pure builders the UI uses.
//
//   npx tsx --tsconfig tsconfig.test.json tests/kitchen-stock/receiving.integration.local.ts
import assert from "node:assert/strict";
import {
  buildInvoiceReview,
  draftsFromInvoice,
  headerDraft,
  linkLine,
  type LineDraft,
} from "../../src/kitchen-purchasing/invoice";
import { buildReceiptPayload, checkKey, classifyCandidates, santiagoDayStart, type ReceiptDraft } from "../../src/kitchen-stock/receiving";
import type { Invoice, Receipt, ReceiptCandidates } from "../../src/kitchen-purchasing/types";

const BASE = process.env.BASE ?? "http://127.0.0.1:3108";
const BACKEND = process.env.BACKEND ?? "http://127.0.0.1:8094";
for (const u of [BASE, BACKEND]) if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u)) throw new Error(`refusing non-local ${u}`);
const KITCHEN = "dev-staff-token"; // profile role kitchen_stock in the isolated DB
const MANAGER = "dev-manager-token";
const OWNER = "dev-owner-token";
const MEMBER = "dev-member-token";
const RUN = Date.now().toString(36);
const results: { name: string; ok: boolean; note?: string }[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Res = { status: number; json: any };
async function call(method: string, path: string, token: string | null, body?: unknown, type?: string): Promise<Res> {
  const headers: Record<string, string> = token ? { authorization: `Bearer ${token}` } : {};
  let payload: BodyInit | undefined;
  if (body !== undefined) {
    headers["content-type"] = type ?? "application/json";
    payload = type ? (body as string) : JSON.stringify(body);
  }
  const r = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  const text = await r.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {}
  return { status: r.status, json };
}
async function step(name: string, fn: () => Promise<string | void>) {
  try {
    const note = await fn();
    results.push({ name, ok: true, note: note || undefined });
    console.log(`✔ ${name}${note ? ` — ${note}` : ""}`);
  } catch (e) {
    results.push({ name, ok: false, note: (e as Error).message });
    console.log(`✖ ${name} — ${(e as Error).message}`);
  }
}

function rutDV(body: number): string {
  let sum = 0;
  let mul = 2;
  for (const d of String(body).split("").reverse()) {
    sum += Number(d) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (sum % 11);
  return r === 11 ? "0" : r === 10 ? "K" : String(r);
}
const RUT_BODY = 76000000 + (Date.now() % 900000);
const RUT = `${RUT_BODY}-${rutDV(RUT_BODY)}`;
const SUPPLIER = `Frutícola Sintética ${RUN}`;

const items: Record<string, { id: string; revision: number }> = {};
async function createItem(key: string, unit: string, count: string | null) {
  const r = await call("POST", "/api/kitchen-stock/items", KITCHEN, {
    name: `${key} ${RUN}`,
    category: "verduras",
    unit,
    package_note: "",
    quantity: null,
    request_id: crypto.randomUUID(),
  });
  assert.equal(r.status, 201, `create ${key} → ${r.status} ${JSON.stringify(r.json)}`);
  items[key] = { id: r.json.item.id, revision: r.json.item.revision };
  if (count !== null) await adjust(key, "set", count, "Conteo inicial");
}
async function adjust(key: string, mode: "set" | "add", amount: string, reason: string) {
  const r = await call("POST", `/api/kitchen-stock/items/${items[key].id}/adjustments`, KITCHEN, {
    mode,
    amount,
    expected_revision: items[key].revision,
    request_id: crypto.randomUUID(),
    reason,
  });
  assert.equal(r.status, 200, `${mode} ${key} → ${r.status} ${JSON.stringify(r.json)}`);
  items[key].revision = r.json.item.revision;
  return r.json.item;
}
async function stock(key: string): Promise<string | null> {
  const r = await call("GET", "/api/kitchen-stock", KITCHEN);
  return r.json.items.find((i: { id: string }) => i.id === items[key].id)?.quantity ?? null;
}
async function check(key: string, quantity: string, arrivedLocal: string, arrivedIso: string, flagged: string[] = []) {
  const r = await call(
    "GET",
    `/api/kitchen-stock/items/${items[key].id}/receipt-candidates?received_at=${encodeURIComponent(santiagoDayStart(arrivedIso))}&quantity=${quantity}&limit=100`,
    KITCHEN,
  );
  assert.equal(r.status, 200, `candidates ${key} → ${r.status}`);
  const item = { quantity: await stock(key) };
  return classifyCandidates(r.json as ReceiptCandidates, arrivedIso, item, checkKey({ itemId: items[key].id, quantity }, arrivedLocal), flagged);
}
const localOf = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

let arrivedLocal = "";
let arrivedIso = "";
let receipt: Receipt;
let payload: ReturnType<typeof buildReceiptPayload>;
let invoice: Invoice;
let settingsRevision = 0;

async function main() {
await step("setup: synthetic ingredients with physical counts (kitchen_stock via BFF)", async () => {
  await createItem("Palta", "un", "4");
  await createItem("Cebolla morada", "kg", "0.5");
  await createItem("Tomate", "kg", "6.2");
  await createItem("Limón", "kg", null);
  await createItem("Sin contar", "kg", null);
  // Counts must precede arrival for a plain addition; datetime-local has minute precision.
  await sleep(61_000 - (Date.now() % 60_000));
  const arrived = new Date();
  arrivedLocal = localOf(arrived);
  arrivedIso = new Date(arrivedLocal).toISOString();
  await sleep(1500);
  // After arrival: a cook already added the tomatoes by hand, and counted the lemons.
  await adjust("Tomate", "add", "5", "Llegó pedido");
  await adjust("Limón", "set", "3.4", "Conteo después de guardar");
  return `arrival ${arrivedIso}, RUT ${RUT}`;
});

await step("roles: no bearer 401; member 403; kitchen_stock lists receipts; kitchen_stock cannot open Compras", async () => {
  assert.equal((await call("GET", "/api/kitchen-stock/receipts", null)).status, 401);
  assert.equal((await call("GET", "/api/kitchen-stock/receipts", MEMBER)).status, 403);
  assert.equal((await call("GET", "/api/kitchen-stock/receipts", KITCHEN)).status, 200);
  assert.equal((await call("GET", "/api/kitchen-purchasing/invoices", KITCHEN)).status, 403);
});

await step("candidates: tomato add after arrival is offered as 'same delivery'; lemon count after arrival blocks adding", async () => {
  const tom = await check("Tomate", "5", arrivedLocal, arrivedIso);
  assert.equal(tom.sameDelivery.length, 1);
  const lim = await check("Limón", "3", arrivedLocal, arrivedIso);
  assert.equal(lim.countsAfter.length, 1);
  return `tomato movement ${tom.sameDelivery[0].movement_id}, lemon count ${lim.countsAfter[0].movement_id}`;
});

await step("refusals are definite and apply nothing: count overlap, duplicate add, uncounted item", async () => {
  const before = await stock("Tomate");
  const lim = await check("Limón", "3", arrivedLocal, arrivedIso);
  const overlap = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, {
    request_id: crypto.randomUUID(),
    supplier_name: SUPPLIER,
    received_at: arrivedIso,
    lines: [{ stock_item_id: items["Limón"].id, quantity: "3", expected_revision: lim.revision, stock_action: "add" }],
  });
  assert.equal(overlap.status, 409);
  assert.equal(overlap.json.code, "receipt_count_overlap");
  const tom = await check("Tomate", "5", arrivedLocal, arrivedIso);
  const dup = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, {
    request_id: crypto.randomUUID(),
    supplier_name: SUPPLIER,
    received_at: arrivedIso,
    lines: [{ stock_item_id: items["Tomate"].id, quantity: "5", expected_revision: tom.revision, stock_action: "add" }],
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.code, "possible_existing_receipt");
  assert.equal(dup.json.movement_id, tom.sameDelivery[0].movement_id);
  const unc = await check("Sin contar", "1", arrivedLocal, arrivedIso);
  const uncounted = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, {
    request_id: crypto.randomUUID(),
    supplier_name: SUPPLIER,
    received_at: arrivedIso,
    lines: [{ stock_item_id: items["Sin contar"].id, quantity: "1", expected_revision: unc.revision, stock_action: "add" }],
  });
  assert.equal(uncounted.status, 409);
  assert.equal(uncounted.json.code, "physical_count_required");
  assert.equal(await stock("Tomate"), before);
  return `${overlap.json.code} · ${dup.json.code} · ${uncounted.json.code}`;
});

await step("confirm once: add palta (un) + cebolla, link tomato entry, lemon already in count", async () => {
  const draft: ReceiptDraft = {
    supplierName: SUPPLIER,
    supplierRut: RUT,
    reference: `G-${RUN}`,
    receivedAt: arrivedLocal,
    lines: [
      { itemId: items["Palta"].id, quantity: "20", evidence: "", check: await check("Palta", "20", arrivedLocal, arrivedIso) },
      { itemId: items["Cebolla morada"].id, quantity: "8", evidence: "", check: await check("Cebolla morada", "8", arrivedLocal, arrivedIso) },
      { itemId: items["Tomate"].id, quantity: "5", evidence: "La anoté yo al llegar el camión", check: await check("Tomate", "5", arrivedLocal, arrivedIso) },
      { itemId: items["Limón"].id, quantity: "3", evidence: "La contamos al guardarla", check: await check("Limón", "3", arrivedLocal, arrivedIso) },
    ],
  };
  draft.lines[2].choice = { action: "link_existing", movementId: draft.lines[2].check!.sameDelivery[0].movement_id! };
  draft.lines[3].choice = { action: "included_in_count", movementId: draft.lines[3].check!.countsAfter[0].movement_id! };
  payload = buildReceiptPayload(draft, crypto.randomUUID());
  const r = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, payload);
  assert.equal(r.status, 201, JSON.stringify(r.json));
  receipt = r.json;
  assert.equal(receipt.replayed, false);
  assert.deepEqual(receipt.lines.map((l) => l.status), ["pending", "pending", "pending", "pending"]);
  assert.equal(await stock("Palta"), "24");
  assert.equal(await stock("Cebolla morada"), "8.5");
  assert.equal(await stock("Tomate"), "11.2"); // 6.2 + the cook's single +5, not doubled
  assert.equal(await stock("Limón"), "3.4");
  return `receipt ${receipt.id} · palta 4→24 · cebolla 0.5→8.5 · tomate 11.2 (not doubled) · limón 3.4`;
});

await step("retry safety: exact retry replays (200, no double posting); changed body with same id → idempotency_mismatch; reused guía → duplicate_receipt_reference", async () => {
  const again = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, payload);
  assert.equal(again.status, 200);
  assert.equal(again.json.replayed, true);
  assert.equal(again.json.id, receipt.id);
  assert.equal(await stock("Palta"), "24");
  const changed = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, { ...payload, supplier_name: SUPPLIER + " bis" });
  assert.equal(changed.status, 409);
  assert.equal(changed.json.code, "idempotency_mismatch");
  const palta = await check("Palta", "1", arrivedLocal, arrivedIso);
  const dupRef = await call("POST", "/api/kitchen-stock/receipts", KITCHEN, {
    request_id: crypto.randomUUID(),
    supplier_name: SUPPLIER,
    supplier_rut: RUT,
    reference: `G-${RUN}`,
    received_at: new Date().toISOString(),
    lines: [{ stock_item_id: items["Palta"].id, quantity: "1", expected_revision: palta.revision, stock_action: "add" }],
  });
  assert.equal(dupRef.status, 409);
  assert.equal(dupRef.json.code, "duplicate_receipt_reference");
  assert.equal(await stock("Palta"), "24");
  return "stock unchanged after replay and refusals";
});

const dte = () => {
  const lines: [string, string, string, number][] = [
    ["Palta Hass granel", "6.78", "kg", 33832],
    ["Tomate larga vida", "5", "kg", 6450],
    ["Cebolla morada", "10", "kg", 9900],
    ["Limón sutil", "3", "kg", 4200],
  ];
  const net = lines.reduce((s, l) => s + l[3], 0);
  const iva = Math.round((net * 19) / 100);
  return (
    `<DTE><Documento><Encabezado><IdDoc><TipoDTE>33</TipoDTE><Folio>${Date.now() % 1000000}</Folio><FchEmis>2026-12-13</FchEmis></IdDoc>` +
    `<Emisor><RUTEmisor>${RUT}</RUTEmisor><RznSoc>${SUPPLIER}</RznSoc></Emisor><Totales><MntNeto>${net}</MntNeto><IVA>${iva}</IVA><MntTotal>${net + iva}</MntTotal></Totales></Encabezado>` +
    lines
      .map(
        ([n, q, u, a], i) =>
          `<Detalle><NroLinDet>${i + 1}</NroLinDet><NmbItem>${n}</NmbItem><QtyItem>${q}</QtyItem><UnmdItem>${u}</UnmdItem><MontoItem>${a}</MontoItem></Detalle>`,
      )
      .join("") +
    `</Documento></DTE>`
  );
};

function linked(inv: Invoice, confirm: Record<number, boolean>): LineDraft[] {
  const byItem = new Map(receipt.lines.map((l) => [l.stock_item_id, l]));
  const order = [items["Palta"].id, items["Tomate"].id, items["Cebolla morada"].id, items["Limón"].id];
  return draftsFromInvoice(inv).map((l, i) => {
    const extracted = inv.lines.find((x) => x.number === l.number)?.extracted;
    const next = linkLine({ ...l, decision: "confirm", cost_basis: "net" }, byItem.get(order[i])!, extracted);
    return { ...next, delivery_confirmed: confirm[l.number] ?? false };
  });
}

await step("invoice-first is allowed: manager uploads the XML; it waits for a match", async () => {
  const r = await call("POST", "/api/kitchen-purchasing/invoices", MANAGER, dte(), "application/xml");
  assert.ok(r.status === 201 || r.status === 200, `upload → ${r.status} ${JSON.stringify(r.json)}`);
  invoice = r.json;
  assert.equal(invoice.lines.length, 4);
  assert.ok(!invoice.lines.some((l) => l.review?.receipt_line_id));
  return `invoice ${invoice.id} · ${invoice.review_state}`;
});

await step("match: palta 6,78 kg ↔ 20 un confirmed, cebolla 10 kg vs 8 kg stays unconfirmed and blocks", async () => {
  const lines = linked(invoice, { 1: true, 2: true, 3: false, 4: true });
  const r = await call("PATCH", `/api/kitchen-purchasing/invoices/${invoice.id}`, MANAGER, buildInvoiceReview(invoice.revision, headerDraft(invoice), lines));
  assert.equal(r.status, 200, JSON.stringify(r.json));
  invoice = r.json;
  assert.notEqual(invoice.review_state, "ready");
  assert.equal(invoice.lines_blocking, 1);
  // Reopen keeps the matches.
  const reread = await call("GET", `/api/kitchen-purchasing/invoices/${invoice.id}`, MANAGER);
  assert.deepEqual(
    reread.json.lines.map((l: Invoice["lines"][number]) => Boolean(l.review?.receipt_line_id)),
    [true, true, true, true],
  );
  assert.equal(reread.json.lines[0].review.billed_quantity, "6.78");
  const rec = await call("GET", `/api/kitchen-stock/receipts/${receipt.id}`, KITCHEN);
  assert.deepEqual(rec.json.lines.map((l: { status: string }) => l.status), ["linked", "linked", "linked", "linked"]);
  return `lines_blocking=${invoice.lines_blocking} · kitchen sees 4 de 4 vinculadas`;
});

await step("guards: comparable mismatch cannot be confirmed; dropping all links → receipt_link_required; billed change needs modify + evidence", async () => {
  const mismatch = await call(
    "PATCH",
    `/api/kitchen-purchasing/invoices/${invoice.id}`,
    MANAGER,
    buildInvoiceReview(invoice.revision, headerDraft(invoice), linked(invoice, { 1: true, 2: true, 3: true, 4: true })),
  );
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.json.code, "receipt_quantity_mismatch");
  const unlinked = draftsFromInvoice(invoice).map((l) => {
    const x = { ...l };
    for (const k of ["receipt_line_id", "billed_quantity", "delivery_confirmed"] as const) Reflect.deleteProperty(x, k);
    return x;
  });
  const dropped = await call("PATCH", `/api/kitchen-purchasing/invoices/${invoice.id}`, MANAGER, buildInvoiceReview(invoice.revision, headerDraft(invoice), unlinked));
  assert.equal(dropped.status, 409);
  assert.equal(dropped.json.code, "receipt_link_required");
  const billed = linked(invoice, { 1: true, 2: true, 3: false, 4: true });
  billed[2] = { ...billed[2], billed_quantity: "8" };
  const silent = await call("PATCH", `/api/kitchen-purchasing/invoices/${invoice.id}`, MANAGER, buildInvoiceReview(invoice.revision, headerDraft(invoice), billed));
  assert.equal(silent.status, 400);
  assert.equal(silent.json.code, "billed_quantity_mismatch");
  return `${mismatch.json.code} · ${dropped.json.code} · ${silent.json.code}`;
});

await step("second invoice cannot claim a receipt line held by the first → receipt_line_already_linked", async () => {
  const r = await call("POST", "/api/kitchen-purchasing/invoices", MANAGER, dte(), "application/xml");
  const other: Invoice = r.json;
  const res = await call("PATCH", `/api/kitchen-purchasing/invoices/${other.id}`, MANAGER, buildInvoiceReview(other.revision, headerDraft(other), linked(other, { 1: true, 2: true, 3: false, 4: true })));
  assert.equal(res.status, 409);
  assert.equal(res.json.code, "receipt_line_already_linked");
});

await step("resolve the onion (credit note for 2 kg: billed 8 kg, modify + evidence), approve WITH legacy sync on → no stock posted", async () => {
  const s = await call("GET", "/api/kitchen-purchasing/settings", OWNER);
  const on = await call("PATCH", "/api/kitchen-purchasing/settings", OWNER, { stock_sync_enabled: true, expected_revision: s.json.revision });
  assert.equal(on.status, 200);
  settingsRevision = on.json.revision;
  const lines = linked(invoice, { 1: true, 2: true, 3: true, 4: true });
  lines[2] = { ...lines[2], decision: "modify", billed_quantity: "8", evidence: "Nota de crédito por 2 kg faltantes", delivery_confirmed: true };
  const saved = await call("PATCH", `/api/kitchen-purchasing/invoices/${invoice.id}`, MANAGER, buildInvoiceReview(invoice.revision, headerDraft(invoice), lines));
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  invoice = saved.json;
  assert.equal(invoice.review_state, "ready");
  const before = { palta: await stock("Palta"), cebolla: await stock("Cebolla morada"), tomate: await stock("Tomate"), limon: await stock("Limón") };
  const approved = await call("POST", `/api/kitchen-purchasing/invoices/${invoice.id}/approve`, MANAGER, {
    expected_revision: invoice.revision,
    expected_settings_revision: settingsRevision,
    request_id: crypto.randomUUID(),
  });
  assert.equal(approved.status, 200, JSON.stringify(approved.json));
  const after = { palta: await stock("Palta"), cebolla: await stock("Cebolla morada"), tomate: await stock("Tomate"), limon: await stock("Limón") };
  assert.deepEqual(after, before);
  const rec = await call("GET", `/api/kitchen-stock/receipts/${receipt.id}`, KITCHEN);
  assert.deepEqual(rec.json.lines.map((l: { status: string }) => l.status), ["costed", "costed", "costed", "costed"]);
  const prices = await call("GET", `/api/kitchen-purchasing/ingredients/${items["Palta"].id}/purchase-prices`, MANAGER);
  const p = prices.json.prices?.[0];
  const off = await call("PATCH", "/api/kitchen-purchasing/settings", OWNER, { stock_sync_enabled: false, expected_revision: settingsRevision });
  assert.equal(off.status, 200);
  return `stock unchanged ${JSON.stringify(after)} · receipt Costeada · palta price ${JSON.stringify({ unit: p?.unit_cost_clp, billed: p?.billed_quantity, billed_unit_cost: p?.billed_unit_cost_clp })} · sync restored off`;
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
if (failed.length) process.exit(1);
}

void main();
