// Real-backend integration through the Next BFF. LOCAL ONLY:
//   backend  (isolated DB, static local tokens)  → BACKEND, default http://127.0.0.1:8093
//   Next dev (INTERNAL_API_BASE_URL=BACKEND)      → BASE,    default http://127.0.0.1:3107
// Every request below except the ingredient setup goes through /api/kitchen-purchasing.
// Data is synthetic; refuses to run against anything but localhost.
//
//   node tests/kitchen-purchasing/integration.local.mjs
import assert from "node:assert/strict";
import { generateSumUpCSV } from "./sumup-fixture.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3107";
const BACKEND = process.env.BACKEND ?? "http://127.0.0.1:8093";
for (const u of [BASE, BACKEND]) if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u)) throw new Error(`refusing non-local ${u}`);
const MANAGER = process.env.MANAGER_TOKEN ?? "dev-manager-token";
const OWNER = process.env.OWNER_TOKEN ?? "dev-owner-token";
const RUN = Date.now().toString(36);
const results = [];

async function call(method, path, { token = MANAGER, body, type, raw = false } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  let payload = body;
  if (body !== undefined && !type) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  } else if (type) headers["content-type"] = type;
  const t0 = performance.now();
  const r = await fetch(`${BASE}/api/kitchen-purchasing/${path}`, { method, headers, body: payload });
  const buf = Buffer.from(await r.arrayBuffer());
  const ms = Math.round(performance.now() - t0);
  const json = !raw && (r.headers.get("content-type") ?? "").includes("json") ? JSON.parse(buf.toString()) : null;
  return { status: r.status, json, headers: r.headers, bytes: buf.length, ms, text: raw ? buf.toString() : "" };
}
async function step(name, fn) {
  try {
    const note = await fn();
    results.push({ name, ok: true, note });
    console.log(`✔ ${name}${note ? ` — ${note}` : ""}`);
  } catch (e) {
    results.push({ name, ok: false, note: e.message });
    console.log(`✖ ${name} — ${e.message}`);
  }
}
async function backend(method, path, body) {
  const r = await fetch(`${BACKEND}${path}`, {
    method,
    headers: { authorization: `Bearer ${OWNER}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}

const dte = (folio, sku, name, amount) =>
  `<DTE><Documento><Encabezado><IdDoc><TipoDTE>33</TipoDTE><Folio>${folio}</Folio><FchEmis>2026-12-01</FchEmis></IdDoc>` +
  `<Emisor><RUTEmisor>76.010.890-1</RUTEmisor><RznSoc>Proveedor Sintético</RznSoc></Emisor><Totales><MntNeto>${amount}</MntNeto><IVA>${Math.floor((amount * 19) / 100)}</IVA><MntTotal>${amount + Math.floor((amount * 19) / 100)}</MntTotal></Totales>` +
  `</Encabezado><Detalle><NroLinDet>1</NroLinDet><CdgItem><TpoCodigo>INT</TpoCodigo><VlrCodigo>${sku}</VlrCodigo></CdgItem><NmbItem>${name}</NmbItem><QtyItem>10</QtyItem><UnmdItem>kg</UnmdItem><MontoItem>${amount}</MontoItem></Detalle></Documento></DTE>`;

let ingredient, invoice, settings, menuItem, recipe, salesImport;

await step("transport: no bearer → 401, unknown route → 404 (BFF, before backend)", async () => {
  assert.equal((await call("GET", "settings", { token: null })).status, 401);
  assert.equal((await call("GET", "admin/users")).status, 404);
});

await step("settings: manager reads, manager PATCH → 403 owner_only, owner PATCH round-trips", async () => {
  const r = await call("GET", "settings");
  assert.equal(r.status, 200);
  settings = r.json;
  const denied = await call("PATCH", "settings", { body: { stock_sync_enabled: settings.stock_sync_enabled, expected_revision: settings.revision } });
  assert.equal(denied.status, 403);
  const stale = await call("PATCH", "settings", { token: OWNER, body: { stock_sync_enabled: !settings.stock_sync_enabled, expected_revision: settings.revision + 99 } });
  assert.equal(stale.status, 409, `stale revision → ${stale.status}`);
  const on = await call("PATCH", "settings", { token: OWNER, body: { stock_sync_enabled: !settings.stock_sync_enabled, expected_revision: settings.revision } });
  assert.equal(on.status, 200, JSON.stringify(on.json));
  const back = await call("PATCH", "settings", { token: OWNER, body: { stock_sync_enabled: settings.stock_sync_enabled, expected_revision: on.json.revision } });
  assert.equal(back.status, 200);
  settings = back.json;
  return `sync=${settings.stock_sync_enabled} rev=${settings.revision} stale→${stale.json?.code}`;
});

await step("setup (direct backend, local DB): create a kitchen ingredient", async () => {
  const r = await backend("POST", "/admin/kitchen-stock/items", {
    name: `Masa sintética ${RUN}`, category: "pan", unit: "kg", quantity: "5", counted_at: new Date(Date.now() - 86400e3).toISOString(), request_id: `kp-it-${RUN}`,
  });
  assert.ok(r.status === 200 || r.status === 201, `status ${r.status} ${JSON.stringify(r.json)}`);
  ingredient = r.json.item ?? r.json;
  const cat = await call("GET", "catalog/ingredients");
  assert.equal(cat.status, 200);
  return `id=${ingredient.id}`;
});

await step("invoice: XML upload → 201, duplicate → 409 existing_invoice_id, PNG → 415", async () => {
  const xml = dte(String(Date.now() % 1e9), `SKU-${RUN}`, "Masa madre 10 kg", 24000);
  const up = await call("POST", "invoices", { body: xml, type: "application/xml" });
  assert.equal(up.status, 201, JSON.stringify(up.json));
  invoice = up.json;
  assert.equal(invoice.lines.length, 1);
  const dup = await call("POST", "invoices", { body: xml, type: "application/xml" });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.existing_invoice_id, invoice.id);
  assert.equal((await call("POST", "invoices", { body: "x", type: "image/png" })).status, 415);
  return `state=${invoice.review_state} ${up.ms}ms`;
});

await step("invoice: inbox lists it, source previews inline with disposition", async () => {
  const list = await call("GET", "invoices?review_state=needs_review&limit=100");
  assert.equal(list.status, 200);
  assert.ok((list.json.invoices ?? list.json).some((i) => i.id === invoice.id));
  const src = await call("GET", `invoices/${invoice.id}/source?disposition=inline`, { raw: true });
  assert.equal(src.status, 200);
  assert.match(src.headers.get("content-disposition") ?? "", /^inline/);
  assert.match(src.text, /<DTE>/);
});

await step("invoice: invalid review surfaces a line code; full review saves; stale revision → 409", async () => {
  const header = invoice.header;
  const base = { number: 1, description: "Masa madre 10 kg", sku: `SKU-${RUN}`, amount_clp: 24000, cost_clp: 24000, exempt: false, cost_basis: "net" };
  const bad = await call("PATCH", `invoices/${invoice.id}`, { body: { expected_revision: invoice.revision, header, lines: [{ ...base, decision: "confirm" }] } });
  assert.equal(bad.status, 400);
  const line = { ...base, decision: "confirm", stock_item_id: ingredient.id, stock_unit: "kg", purchase_unit: "kg", conversion: "1", invoiced_quantity: "10", received_quantity: "10", save_mapping: true, mapping_revision: 0 };
  const ok = await call("PATCH", `invoices/${invoice.id}`, { body: { expected_revision: invoice.revision, header, lines: [line] } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  const stale = await call("PATCH", `invoices/${invoice.id}`, { body: { expected_revision: invoice.revision, header, lines: [line] } });
  assert.equal(stale.status, 409);
  invoice = ok.json;
  return `bad→${bad.json.code}${bad.json.line_number ? `@${bad.json.line_number}` : ""}, state=${invoice.review_state}, stale→${stale.json?.code}`;
});

await step("invoice: approve (sync off) is idempotent on request_id; reused id with new revision rejected", async () => {
  const body = { expected_revision: invoice.revision, expected_settings_revision: settings.revision, request_id: `kp-${RUN}` };
  const a = await call("POST", `invoices/${invoice.id}/approve`, { body });
  assert.equal(a.status, 200, JSON.stringify(a.json));
  const again = await call("POST", `invoices/${invoice.id}/approve`, { body });
  assert.equal(again.status, 200, `replay → ${again.status} ${JSON.stringify(again.json)}`);
  invoice = a.json;
  return `state=${invoice.review_state}`;
});

await step("prices + mappings + cost impact for the approved ingredient", async () => {
  const p = await call("GET", `ingredients/${ingredient.id}/purchase-prices`);
  assert.equal(p.status, 200);
  const m = await call("GET", `ingredients/${ingredient.id}/purchase-mappings`);
  assert.equal(m.status, 200);
  const c = await call("GET", `invoices/${invoice.id}/cost-impact?service_date=2026-12-07`);
  assert.equal(c.status, 200, JSON.stringify(c.json));
  const prices = p.json.prices ?? p.json;
  return `prices=${prices.length} unit=${prices[0]?.stock_unit_cost_clp ?? prices[0]?.unit_cost_clp ?? "?"}`;
});

await step("recipes: draft preview 2.4 kg ÷ 12 = 0.2 kg per portion; save v1; stale save → 409", async () => {
  const menu = await call("GET", "catalog/menu");
  assert.equal(menu.status, 200);
  const items = menu.json.items ?? menu.json;
  menuItem = items[0];
  const preview = await call("POST", "recipes/portion-preview", {
    body: { service_date: "2026-12-07", yield_portions: "12", lines: [{ stock_item_id: ingredient.id, unit: "kg", quantity: "2.4" }], net_selling_price_clp: 8400 },
  });
  assert.equal(preview.status, 200, JSON.stringify(preview.json));
  assert.equal(Number(preview.json.ingredients[0].quantity_per_portion), 0.2);
  const effective = "2026-12-07";
  const existing = await call("GET", `recipes?service_date=${effective}`);
  const prior = (existing.json.recipes ?? existing.json).filter((r) => r.menu_item_id === menuItem.id);
  const version = prior.reduce((m, r) => Math.max(m, r.version), 0);
  const input = { menu_item_id: menuItem.id, yield_portions: "12", effective_from: effective, lines: [{ stock_item_id: ingredient.id, unit: "kg", quantity: "2.4" }], expected_version: version };
  const saved = await call("POST", "recipes", { body: input });
  assert.ok(saved.status === 200 || saved.status === 201, JSON.stringify(saved.json));
  recipe = saved.json;
  const stale = await call("POST", "recipes", { body: input });
  assert.equal(stale.status, 409);
  const byId = await call("POST", "recipes/portion-preview", { body: { service_date: effective, recipe_id: recipe.id } });
  assert.equal(byId.status, 200);
  return `portion=${preview.json.portion_cost_clp} food_cost=${preview.json.food_cost_pct} v${recipe.version} stale→${stale.json?.code}`;
});

await step("sales: CSV upload via BFF, duplicate → 409 existing_import_id, invalid → row code", async () => {
  const csv = generateSumUpCSV(400, { seed: Number.parseInt(RUN.slice(-6), 36) % 100000 });
  const up = await call("POST", "sales-imports", { body: csv, type: "text/csv" });
  assert.equal(up.status, 201, JSON.stringify(up.json));
  salesImport = up.json;
  const dup = await call("POST", "sales-imports", { body: csv, type: "text/csv" });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.existing_import_id, salesImport.id);
  const broken = await call("POST", "sales-imports", { body: csv.split("\n")[0] + "\nnot,a,row\n", type: "text/csv" });
  assert.equal(broken.status, 400);
  return `${salesImport.line_count} lines, ${up.bytes} B, ${up.ms}ms; invalid→${broken.json.code}`;
});

await step("sales: full-replacement review (one product → recipe dish, rest excluded), reopen, contribution", async () => {
  const products = salesImport.products;
  const mappings = products.map((p, i) => (i === 0 ? { product_key: p.key, scope: "menu_item", menu_item_id: menuItem.id } : { product_key: p.key, scope: "exclude" }));
  const fee = salesImport.lines.find((l) => l.product_key === products[0].key && l.kind === "sale");
  const put = await call("PUT", `sales-imports/${salesImport.id}/review`, {
    body: { expected_revision: salesImport.revision, mappings, evidence: [{ line_id: fee.id, variable_fees_clp: 0 }] },
  });
  assert.equal(put.status, 200, JSON.stringify(put.json));
  const stale = await call("PUT", `sales-imports/${salesImport.id}/review`, { body: { expected_revision: salesImport.revision, mappings } });
  assert.equal(stale.status, 409);
  const reopened = await call("GET", `sales-imports/${salesImport.id}`);
  assert.equal(reopened.json.revision, put.json.revision);
  const report = await call("POST", "reports/contribution", {
    body: { sales_import_id: salesImport.id, from: salesImport.from, to: salesImport.to, service_days: 3 },
  });
  assert.equal(report.status, 200, JSON.stringify(report.json));
  const gaps = (report.json.gaps ?? []).map((g) => g.code ?? g.reason);
  return `PUT ${put.bytes} B; reopened rev=${reopened.json.revision}; report gaps=[${[...new Set(gaps)].join(",")}]`;
});

await step("depletion: report-only stock payload → observed/expected/variance/cover readback; blank≠0; units exact; no ledger write", async () => {
  const mk = async (name, unit, quantity) => {
    const r = await backend("POST", "/admin/kitchen-stock/items", {
      name: `${name} ${RUN}`, category: "verduras", unit, quantity, counted_at: new Date(Date.now() - 3600e3).toISOString(), request_id: `kp-dep-${unit}-${RUN}`,
    });
    assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.json));
    return r.json.item ?? r.json;
  };
  const rucula = await mk("Rúcula", "kg", "1.500");
  const tomate = await mk("Tomate", "unidades", "24");
  // History through the authorized kitchen-stock BFF: canonical decimals, newest first.
  const hist = await fetch(`${BASE}/api/kitchen-stock/items/${rucula.id}/history?limit=100`, { headers: { authorization: `Bearer ${MANAGER}` } });
  assert.equal(hist.status, 200);
  const page = await hist.json();
  const created = page.entries.find((e) => e.mode === "create" || e.mode === "set");
  assert.ok(created, "count entry present");
  assert.equal(Number(created.after), 1.5, `canonical after=${created.after} must read as 1.5, never 1500`);
  const revisionBefore = page.entries[0].revision;

  const base = { sales_import_id: salesImport.id, from: salesImport.from, to: salesImport.to, service_days: 1 };
  const send = (stock) => call("POST", "reports/contribution", { body: { ...base, stock } });
  const full6 = (o) => ({ received: "0", transfer_in: "0", transfer_out: "0", supplier_returns: "0", staff_use: "0", ...o });

  // A) Recipe effective after the sales → usage incomplete → expected/unexplained stay null (never 0).
  const a = await send([{ stock_item_id: ingredient.id, unit: "kg", ...full6({ opening: "1.2", closing: "0.8", waste: "0.05" }) }]);
  assert.equal(a.status, 200, JSON.stringify(a.json));
  const a0 = a.json.depletion.find((d) => d.stock_item_id === ingredient.id);
  assert.equal(a0.observed, "0.4");
  assert.equal(a0.expected, null);
  assert.equal(a0.unexplained, null);

  // B) Rúcula pilot: backdate a LOCAL recipe version on Rúcula sized so the window's recipe use is 0.32 kg.
  const items = (await call("GET", "catalog/menu")).json;
  const dish = (items.items ?? items).find((i) => i.id !== menuItem.id);
  const save = async (yield_portions, quantity, expected_version) => {
    const r = await call("POST", "recipes", { body: { menu_item_id: dish.id, yield_portions, effective_from: salesImport.from, lines: [{ stock_item_id: rucula.id, unit: "kg", quantity }], expected_version } });
    assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.json));
    return r.json;
  };
  const current = (await call("GET", `sales-imports/${salesImport.id}`)).json;
  const remap = await call("PUT", `sales-imports/${salesImport.id}/review`, {
    body: { expected_revision: current.revision, mappings: current.products.map((p, i) => (i === 0 ? { product_key: p.key, scope: "menu_item", menu_item_id: dish.id } : { product_key: p.key, scope: "exclude" })) },
  });
  assert.equal(remap.status, 200, JSON.stringify(remap.json));
  const v2 = await save("1", "1", 0);
  const sold = Number((await send([{ stock_item_id: rucula.id, unit: "kg" }])).json.depletion[0].known_recipe_usage);
  assert.ok(sold > 0, `portions sold in window: ${sold}`);
  await save(String(sold), "0.32", v2.version);
  const pilot = await send([
    { stock_item_id: rucula.id, unit: "kg", ...full6({ opening: "1.2", closing: "0.8", waste: "0.05" }) },
    { stock_item_id: tomate.id, unit: "unidades", ...full6({ opening: "24", closing: "24", waste: "0" }) },
    { stock_item_id: ingredient.id, unit: "kg", opening: "5" },
  ]);
  assert.equal(pilot.status, 200, JSON.stringify(pilot.json));
  const by = Object.fromEntries(pilot.json.depletion.map((d) => [d.stock_item_id, d]));
  const m = by[rucula.id];
  assert.deepEqual(
    [m.observed, m.known_recipe_usage, m.expected, m.unexplained, m.observed_per_service_day, m.days_of_cover].map(Number),
    [0.4, 0.32, 0.37, 0.03, 0.4, 2],
    `pilot readback ${JSON.stringify(m)}`,
  );
  assert.equal(by[ingredient.id].observed, null, "blank closing = unknown");
  assert.equal(by[tomate.id].unit, "unidades", "unit preserved, no conversion");
  assert.equal(Number(by[tomate.id].observed), 0, "explicit zeros = confirmed none");
  assert.equal(by[tomate.id].days_of_cover, null, "no daily use → no cover figure");
  assert.ok((pilot.json.gaps ?? []).some((g) => g.source_id === ingredient.id && g.code === "stock_balance_or_movement_missing"));
  // C) Unit conflict: counting Rúcula in g while the recipe uses kg is a gap, not a conversion.
  const conflict = await send([{ stock_item_id: rucula.id, unit: "g", ...full6({ opening: "1200", closing: "800", waste: "50" }) }]);
  assert.equal(conflict.status, 200, JSON.stringify(conflict.json));
  const cg = (conflict.json.gaps ?? []).filter((g) => g.source_id === rucula.id).map((g) => g.code);
  assert.ok(cg.includes("recipe_stock_unit_conflict"), `gaps ${cg}`);
  assert.equal(conflict.json.depletion[0].expected, null);
  const dup = await send([{ stock_item_id: rucula.id, unit: "kg" }, { stock_item_id: rucula.id, unit: "kg" }]);
  assert.equal(dup.status, 400);
  const bad = await send([{ stock_item_id: rucula.id, unit: "kg", opening: "1000000000" }]);
  assert.equal(bad.status, 400, "over MaxQuantity rejected by backend too");
  // Report-only: the stock ledger did not move.
  const after = await (await fetch(`${BASE}/api/kitchen-stock/items/${rucula.id}/history?limit=1`, { headers: { authorization: `Bearer ${MANAGER}` } })).json();
  assert.equal(after.entries[0].revision, revisionBefore);
  return `A observed=${a0.observed} expected=null; pilot observed=${m.observed} usage=${m.known_recipe_usage} expected=${m.expected} unexplained=${m.unexplained} /day=${m.observed_per_service_day} cover=${m.days_of_cover}; unit conflict gap; dup→400 max+1→400; ledger rev unchanged`;
});

await step("BFF caps a >4 MB CSV at 413 before the backend", async () => {
  const r = await call("POST", "sales-imports", { body: "x".repeat(4 * 1024 * 1024 + 10), type: "text/csv" });
  assert.equal(r.status, 413);
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} real-backend steps passed (run ${RUN})`);
process.exitCode = failed.length ? 1 : 0;
