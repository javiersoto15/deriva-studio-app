// LOCAL ONLY. Seeds a synthetic cost history for Costos de carta into the local
// backend (through the real BFF), then backdates approval/upload instants in the
// local scratch database so the timeline has distinct days. Never point at prod.
//
//   DB=deriva_costos_fe_20261208 node tests/kitchen-purchasing/browser/costs-seed.local.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const BASE = process.env.BASE ?? "http://127.0.0.1:3107";
const BACKEND = process.env.BACKEND ?? "http://127.0.0.1:8093";
const DB = process.env.DB;
for (const u of [BASE, BACKEND]) if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(u)) throw new Error(`refusing non-local ${u}`);
if (!DB || !/^deriva_[a-z0-9_]+$/.test(DB) || /prod/.test(DB)) throw new Error("DB must name a local scratch database");
const TOKEN = "dev-manager-token";
const RUN = Date.now().toString(36);

async function call(method, path, body, type = "application/json", root = `${BASE}/api/kitchen-purchasing/`) {
  const r = await fetch(`${root}${path}`, {
    method,
    headers: { authorization: `Bearer ${TOKEN}`, "content-type": type },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
  });
  const json = await r.json().catch(() => null);
  return { status: r.status, json };
}
const sql = (q) => execFileSync("psql", ["-d", DB, "-v", "ON_ERROR_STOP=1", "-Atc", q], { encoding: "utf8" }).trim();

// ---------- ingredients ----------
const ING = {
  pollo: ["Pechuga de pollo", "kg"],
  palta: ["Palta Hass", "kg"],
  tomate: ["Tomate", "kg"],
  quinoa: ["Quinoa", "kg"],
  aceite: ["Aceite de oliva", "l"],
  pastrami: ["Pastrami", "kg"],
  pan: ["Pan de masa madre", "un"],
  mayo: ["Mayonesa casera", "kg"],
};
const ids = {};
for (const [key, [name, unit]] of Object.entries(ING)) {
  const r = await call("POST", "admin/kitchen-stock/items", { name, category: "otros", unit, quantity: "5", counted_at: new Date(Date.now() - 40 * 86400e3).toISOString(), request_id: `costs-${key}-${RUN}` }, "application/json", `${BACKEND}/`);
  assert.ok(r.status === 200 || r.status === 201, `${key}: ${r.status} ${JSON.stringify(r.json)}`);
  ids[key] = (r.json.item ?? r.json).id;
}

// ---------- invoices ----------
const SUPPLIERS = {
  agro: ["76.010.890-1", "Agrosuper Sintético"],
  huerto: ["77.123.456-9", "Huerto Urbano Sintético"],
  andina: ["76.555.444-6", "Distribuidora Andina Sintética"],
};
let folio = 70000 + (Date.now() % 9000);
const settings = (await call("GET", "settings")).json;

/** lines: [ingKey, qty, unitPrice] ; approve: Santiago day (or null = pending). */
async function invoice(supplier, issue, approve, lines) {
  const [rutE, name] = SUPPLIERS[supplier];
  const f = String(folio++);
  const net = lines.reduce((s, [, q, p]) => s + q * p, 0);
  const iva = Math.floor((net * 19) / 100);
  const det = lines
    .map(([k, q, p], i) => `<Detalle><NroLinDet>${i + 1}</NroLinDet><CdgItem><TpoCodigo>INT</TpoCodigo><VlrCodigo>${k}-${RUN}</VlrCodigo></CdgItem><NmbItem>${ING[k][0]}</NmbItem><QtyItem>${q}</QtyItem><UnmdItem>${ING[k][1]}</UnmdItem><MontoItem>${q * p}</MontoItem></Detalle>`)
    .join("");
  const xml = `<DTE><Documento><Encabezado><IdDoc><TipoDTE>33</TipoDTE><Folio>${f}</Folio><FchEmis>${issue}</FchEmis></IdDoc><Emisor><RUTEmisor>${rutE}</RUTEmisor><RznSoc>${name}</RznSoc></Emisor><Totales><MntNeto>${net}</MntNeto><IVA>${iva}</IVA><MntTotal>${net + iva}</MntTotal></Totales></Encabezado>${det}</Documento></DTE>`;
  const up = await call("POST", "invoices", xml, "application/xml");
  assert.equal(up.status, 201, JSON.stringify(up.json));
  let inv = up.json;
  const reviewLines = lines.map(([k, q, p], i) => ({
    number: i + 1, description: ING[k][0], sku: `${k}-${RUN}`, amount_clp: q * p, cost_clp: q * p, exempt: false, cost_basis: "net",
    decision: "confirm", stock_item_id: ids[k], stock_unit: ING[k][1], purchase_unit: ING[k][1], conversion: "1",
    invoiced_quantity: String(q), received_quantity: String(q), save_mapping: false,
  }));
  const rev = await call("PATCH", `invoices/${inv.id}`, { expected_revision: inv.revision, header: inv.header, lines: reviewLines });
  assert.equal(rev.status, 200, JSON.stringify(rev.json));
  inv = rev.json;
  // Upload instant: the morning of the issue day (Santiago), so pending/eligibility logic sees it then.
  sql(`UPDATE kitchen_invoices SET created_at = '${issue} 09:00:00-03' WHERE id = '${inv.id}'`);
  if (approve) {
    const a = await call("POST", `invoices/${inv.id}/approve`, { expected_revision: inv.revision, expected_settings_revision: settings.revision, request_id: `costs-${f}` });
    assert.equal(a.status, 200, JSON.stringify(a.json));
    const at = approve.includes(" ") ? approve : `${approve} 11:00:00-03`;
    sql(`UPDATE kitchen_invoices SET approved_at = '${at}' WHERE id = '${inv.id}'`);
  } else {
    sql(`UPDATE kitchen_invoices SET created_at = now() - interval '2 hours' WHERE id = '${inv.id}'`);
  }
  return { id: inv.id, folio: f };
}

const out = {};
out.i1 = await invoice("agro", "2026-11-13", "2026-11-14", [["pollo", 10, 6100], ["pastrami", 4, 14900]]);
out.i2 = await invoice("huerto", "2026-11-13", "2026-11-14 12:00:00", [["palta", 10, 4500], ["tomate", 10, 1950]]);
out.i3 = await invoice("andina", "2026-11-12", "2026-11-14 12:30:00", [["quinoa", 5, 3200], ["aceite", 5, 8500]]);
out.i4 = await invoice("andina", "2026-11-28", "2026-11-29", [["quinoa", 5, 3200], ["aceite", 5, 8500]]); // same unit price → sin efecto
out.i5 = await invoice("agro", "2026-12-03", "2026-12-04 10:00:00", [["pollo", 10, 6490]]);
out.i6 = await invoice("huerto", "2026-12-03", "2026-12-04 16:00:00", [["palta", 10, 4740], ["tomate", 10, 1950]]);
out.i7 = await invoice("huerto", "2026-12-04", "2026-12-05", [["palta", 10, 4100], ["tomate", 10, 1950]]);
out.i8 = await invoice("huerto", "2026-11-26", "2026-12-06", [["palta", 10, 4900]]); // late, older issue → superseded
out.i9 = await invoice("huerto", "2026-12-07", null, [["palta", 10, 4300], ["tomate", 10, 2100]]); // pending

// ---------- recipes ----------
async function recipe(menuItemId, effective, yieldPortions, lines, createdAt) {
  const existing = (await call("GET", `recipes?service_date=${effective}`)).json;
  const prior = (existing.recipes ?? []).filter((r) => r.menu_item_id === menuItemId);
  const version = prior.reduce((m, r) => Math.max(m, r.version), 0);
  const r = await call("POST", "recipes", {
    menu_item_id: menuItemId, yield_portions: String(yieldPortions), effective_from: effective, expected_version: version,
    lines: lines.map(([k, q]) => ({ stock_item_id: ids[k], unit: ING[k][1], quantity: String(q) })),
  });
  assert.ok(r.status === 200 || r.status === 201, `${menuItemId}: ${r.status} ${JSON.stringify(r.json)}`);
  sql(`UPDATE kitchen_recipe_versions SET created_at = '${createdAt}' WHERE id = '${r.json.id}'`);
  return r.json;
}
// Ensalada de Estación: v1 (palta 120 g), v2 from 01 dic (palta 150 g). Yield 12.
await recipe("ensalada-estacion", "2026-11-01", 12, [["pollo", 2.4], ["palta", 1.44], ["tomate", 1.5], ["quinoa", 0.9], ["aceite", 0.24]], "2026-11-01 10:00:00-03");
await recipe("ensalada-estacion", "2026-12-01", 12, [["pollo", 2.4], ["palta", 1.8], ["tomate", 1.5], ["quinoa", 0.9], ["aceite", 0.24]], "2026-12-01 10:00:00-03");
await recipe("bowl-natural", "2026-11-01", 10, [["quinoa", 0.8], ["palta", 1.0], ["tomate", 0.8]], "2026-11-01 10:05:00-03");
await recipe("brochetas", "2026-11-01", 8, [["pollo", 1.6], ["tomate", 0.6], ["aceite", 0.08]], "2026-11-01 10:10:00-03");
// Deli Pastrami: pan and mayonesa never invoiced → Falta precio · 2.
await recipe("deli-pastrami", "2026-11-01", 10, [["pastrami", 1.2], ["pan", 10], ["mayo", 0.25]], "2026-11-01 10:15:00-03");

const snap = (await call("GET", "costs/menu")).json;
console.log("totals", JSON.stringify(snap.totals));
for (const id of ["ensalada-estacion", "bowl-natural", "brochetas", "deli-pastrami"]) {
  const i = snap.items.find((x) => x.menu_item_id === id);
  console.log(id, i.coverage, i.portion_cost_clp, i.food_cost_pct, JSON.stringify(i.last_change));
}
const tl = (await call("GET", "costs/menu-items/ensalada-estacion/timeline?from=2026-09-10&to=2026-12-08&basis=fixed")).json;
console.log("baseline", JSON.stringify(tl.baseline));
for (const e of tl.events) console.log(e.type, e.approved_on, e.point.service_date, e.previous_cost_clp, "→", e.new_cost_clp, "close", e.closing_cost_clp, (e.sources ?? []).map((s) => `${s.effect}${s.no_effect_reason ? ":" + s.no_effect_reason : ""}`).join(","));
console.log(JSON.stringify(out));
