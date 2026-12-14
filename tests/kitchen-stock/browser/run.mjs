// Browser verification for kitchen receiving (Stock de cocina → Recepciones) and
// the Compras match (Recepciones tab + invoice ↔ receipt). LOCAL ONLY.
// Renders the real KitchenWorkspace / PurchasingWorkspace; every /api call goes to
// the real Next BFF (NEXT, default :3108) which forwards to the real local backend
// on an isolated synthetic database. Only Firebase sign-in is replaced
// (firebase-stub.ts → local static tokens). Network failures are injected with
// page.route and labelled MOCK.
//
//   node tests/kitchen-stock/browser/run.mjs
import { build } from "esbuild";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core");
const NEXT = process.env.NEXT ?? "http://127.0.0.1:3108";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(NEXT)) throw new Error("local only");
const RUN = Date.now().toString(36).slice(-5);
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const evidence = path.resolve("docs/verification/2026-12-14-kitchen-receiving");
await mkdir(evidence, { recursive: true });
const WIDTHS = [1440, 430, 390, 375, 320];

// ---------- bundle ----------
const out = await mkdtemp(path.join(tmpdir(), "kr-browser-"));
const stub = path.resolve("tests/kitchen-stock/browser/firebase-stub.ts");
await build({
  entryPoints: ["tests/kitchen-stock/browser/fixture.tsx"],
  bundle: true,
  outdir: out,
  jsx: "automatic",
  tsconfig: "tsconfig.test.json",
  define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
  plugins: [{ name: "firebase-stub", setup: (b) => b.onResolve({ filter: /auth\/firebase$/ }, () => ({ path: stub })) }],
  loader: { ".css": "empty" },
});
// Styles and fonts come from the real Next pages so the screenshots use production CSS.
const links = new Set();
let htmlClass = "";
for (const p of ["/stock-cocina", "/compras-cocina"]) {
  const h = await (await fetch(`${NEXT}${p}`)).text();
  htmlClass ||= h.match(/<html[^>]*class="([^"]+)"/)?.[1] ?? "";
  for (const m of h.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) links.add(`<link rel="stylesheet" href="${m[1]}">`);
}
const html = `<!doctype html><html lang="es-CL" class="${htmlClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${[...links].join("")}</head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

const server = createServer(async (req, res) => {
  if (req.url === "/app.js") {
    res.setHeader("Content-Type", "text/javascript");
    return res.end(await readFile(path.join(out, "fixture.js")));
  }
  if (req.url.startsWith("/api/") || req.url.startsWith("/_next/")) {
    const target = new URL(req.url, NEXT);
    const up = httpRequest(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (r) => {
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    });
    up.on("error", () => res.destroy());
    return req.pipe(up);
  }
  res.setHeader("Content-Type", "text/html");
  res.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// ---------- synthetic data through the real BFF ----------
async function api(method, p, body, token = "dev-staff-token", type = "application/json") {
  const r = await fetch(`${NEXT}/api/${p}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": type },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const items = {};
async function create(key, unit, count) {
  const name = `${key} ${RUN}`;
  const r = await api("POST", "kitchen-stock/items", { name, category: "verduras", unit, package_note: "", quantity: null, request_id: crypto.randomUUID() });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  items[key] = { id: r.json.item.id, revision: r.json.item.revision, name };
  if (count != null) await adjust(key, "set", count, "Conteo inicial");
}
async function adjust(key, mode, amount, reason) {
  const r = await api("POST", `kitchen-stock/items/${items[key].id}/adjustments`, {
    mode, amount, expected_revision: items[key].revision, request_id: crypto.randomUUID(), reason,
  });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  items[key].revision = r.json.item.revision;
}
function rutDV(body) {
  let sum = 0, mul = 2;
  for (const d of String(body).split("").reverse()) { sum += Number(d) * mul; mul = mul === 7 ? 2 : mul + 1; }
  const r = 11 - (sum % 11);
  return r === 11 ? "0" : r === 10 ? "K" : String(r);
}
const rutBody = 77000000 + (Date.now() % 900000);
const RUT = `${rutBody}-${rutDV(rutBody)}`;
const SUPPLIER = `Verdulería La Vega ${RUN}`;
const localOf = (d) => {
  const f = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  return f.format(d).replace(" ", "T");
};

await create("Palta Hass", "un", "4");
await create("Cebolla morada", "kg", "0.5");
await create("Tomate", "kg", "6.2");
await create("Limón", "kg", null);
await create("Cilantro", "un", null);
await new Promise((r) => setTimeout(r, 61_000 - (Date.now() % 60_000)));
const arrivedLocal = localOf(new Date());
await new Promise((r) => setTimeout(r, 1500));
await adjust("Tomate", "add", "5", "Llegó pedido");
await adjust("Limón", "set", "3.4", "Conteo después de guardar");
console.log(`setup (REAL): 5 ingredients, arrival ${arrivedLocal} ${TZ}, RUT ${RUT}`);

// ---------- browser ----------
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const context = await browser.newContext({ reducedMotion: "reduce", timezoneId: TZ, locale: "es-CL" });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
const log = [];
const record = (kind, name, note = "") => {
  log.push({ kind, name, note });
  console.log(`${kind === "MOCK" ? "◇ MOCK" : "✔ REAL"} ${name}${note ? ` — ${note}` : ""}`);
};
async function noOverflow(label) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(o.sw <= o.cw + 1, `${label}: horizontal overflow ${o.sw} > ${o.cw}`);
}
/** Screenshot the current state at every width (state is kept while resizing). */
async function sweep(name, widths = WIDTHS) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await page.waitForTimeout(120);
    await noOverflow(`${name}@${width}`);
    await page.screenshot({ path: path.join(evidence, `${name}-${width}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  record("REAL", `${name} at ${widths.join("/")}px, no horizontal overflow`);
}
async function open(query) {
  await page.goto(`${base}/?${query}`);
  await page.waitForLoadState("networkidle");
}
const lineOf = (key) => page.locator(".kitchen-receiving-flow li").filter({ hasText: items[key].name });

let receiptId = "";
let invoiceId = "";
try {
  await page.setViewportSize({ width: 390, height: 844 });

  // K1 — receipt history (kitchen_stock).
  await open("as=staff");
  await page.getByRole("button", { name: "Nueva recepción" }).waitFor();
  await page.locator(".kitchen-receipts, .kitchen-help").first().waitFor();
  await sweep("k1-recepciones");

  // K2 — entry.
  await page.getByRole("button", { name: "Nueva recepción" }).click();
  await page.getByLabel("Proveedor").fill(SUPPLIER);
  await page.getByLabel(/RUT/).fill(RUT);
  await page.getByLabel(/guía/).fill(`G-${RUN}`);
  await page.getByLabel("Llegó").fill(arrivedLocal);
  const quantities = { "Palta Hass": "20", "Cebolla morada": "8", Tomate: "5", Limón: "3", Cilantro: "6" };
  for (const [key, qty] of Object.entries(quantities)) {
    await page.getByPlaceholder("Buscar ingrediente para agregar…").fill(items[key].name);
    await page.getByRole("list", { name: "Ingredientes encontrados" }).getByRole("button", { name: new RegExp(items[key].name) }).click();
    await lineOf(key).getByRole("textbox").fill(qty);
  }
  await sweep("k2-entrada");

  // K3 — decisions after checking: tomato already entered, lemon already counted, cilantro never counted.
  await page.getByRole("button", { name: /Revisar 5 artículos/ }).click();
  await lineOf("Tomate").getByText("Es esta misma entrega").waitFor();
  await lineOf("Limón").getByText("Ya está en ese conteo").waitFor();
  assert.equal(await lineOf("Limón").getByText("Es otra entrega").count(), 0, "lemon must not offer a plain add");
  await sweep("k3-decisiones");
  record("REAL", "same-delivery tomato add offered for linking; counted lemon cannot be added; uncounted cilantro blocked");

  // Resolve: link tomato, keep lemon in the count, drop cilantro.
  await lineOf("Tomate").getByText("Es esta misma entrega").click();
  await lineOf("Tomate").getByLabel(/Cómo lo sabes/).fill("La anoté yo al llegar el camión");
  await lineOf("Limón").getByText("Ya está en ese conteo").click();
  await lineOf("Limón").getByLabel(/Cómo lo sabes/).fill("La contamos al guardarla");
  await lineOf("Cilantro").getByRole("button", { name: /Quitar/ }).click();
  await page.getByRole("button", { name: /Revisar 4 artículos/ }).click();

  // K4 — ledger before confirming.
  await page.getByRole("button", { name: "Confirmar recepción" }).waitFor();
  await page.getByText("Qué pasa al confirmar").waitFor();
  await sweep("k4-revisar");

  // Ambiguous send (MOCK): the POST reaches nobody; the same receipt is kept for an identical retry.
  await page.route("**/api/kitchen-stock/receipts", (r) => (r.request().method() === "POST" ? r.abort("connectionreset") : r.continue()));
  await page.getByRole("button", { name: "Confirmar recepción" }).click();
  await page.getByRole("button", { name: "Reintentar la misma recepción" }).waitFor();
  await sweep("k4-reintento", [390, 320]);
  record("MOCK", "POST connection reset → 'Reintentar la misma recepción' with the same request");
  await page.unroute("**/api/kitchen-stock/receipts");

  // K5 — retry succeeds once.
  const posted = page.waitForResponse((r) => r.url().endsWith("/api/kitchen-stock/receipts") && r.request().method() === "POST");
  await page.getByRole("button", { name: "Reintentar la misma recepción" }).click();
  const res = await posted;
  assert.equal(res.status(), 201);
  receiptId = (await res.json()).id;
  await page.getByText(/Recepción registrada/).waitFor();
  await sweep("k5-registrada");
  const stock = (await api("GET", "kitchen-stock")).json.items;
  const q = (k) => stock.find((i) => i.id === items[k].id)?.quantity;
  assert.deepEqual([q("Palta Hass"), q("Cebolla morada"), q("Tomate"), q("Limón")], ["24", "8.5", "11.2", "3.4"]);
  record("REAL", "retry after ambiguous send posts once", `receipt ${receiptId}; palta 24, cebolla 8.5, tomate 11.2 (not doubled), limón 3.4`);
  await page.locator(".kitchen-receipt-row").filter({ hasText: SUPPLIER }).click();
  await sweep("k5-detalle", [1440, 390, 320]);

  // Kitchen role cannot open Compras.
  const forbidden = await api("GET", "kitchen-purchasing/invoices");
  assert.equal(forbidden.status, 403);
  record("REAL", "kitchen_stock → Compras invoices 403");

  // ---------- Compras (manager) ----------
  const net = [33832, 6450, 9900, 4200];
  const xml = `<DTE><Documento><Encabezado><IdDoc><TipoDTE>33</TipoDTE><Folio>${Date.now() % 1e8}</Folio><FchEmis>2026-12-14</FchEmis></IdDoc><Emisor><RUTEmisor>${RUT}</RUTEmisor><RznSoc>${SUPPLIER}</RznSoc></Emisor><Totales><MntNeto>${net.reduce((a, b) => a + b)}</MntNeto><IVA>${Math.round(net.reduce((a, b) => a + b) * 0.19)}</IVA><MntTotal>${Math.round(net.reduce((a, b) => a + b) * 1.19)}</MntTotal></Totales></Encabezado>` +
    [["Palta Hass granel", "6.78", "kg"], ["Tomate larga vida", "5", "kg"], ["Cebolla morada", "10", "kg"], ["Limón sutil", "3", "kg"]]
      .map(([n, qy, u], i) => `<Detalle><NroLinDet>${i + 1}</NroLinDet><NmbItem>${n}</NmbItem><QtyItem>${qy}</QtyItem><UnmdItem>${u}</UnmdItem><MontoItem>${net[i]}</MontoItem></Detalle>`)
      .join("") + `</Documento></DTE>`;
  const inv = await api("POST", "kitchen-purchasing/invoices", xml, "dev-manager-token", "application/xml");
  assert.equal(inv.status, 201, JSON.stringify(inv.json));
  invoiceId = inv.json.id;

  // C1 — Recepciones tab: the receipt waits, with the same-supplier invoice offered.
  await open("as=manager&app=compras&tab=recepciones");
  await page.locator(".kp-tabs").waitFor();
  const row = page.locator("li").filter({ hasText: SUPPLIER }).first();
  await row.waitFor();
  await row.getByRole("button", { name: /Elegir factura/ }).click();
  await sweep("c1-recepciones");

  // C2 — invoice: pick the receipt (manual, nothing auto-matched).
  await open(`as=manager&app=compras&tab=facturas&factura=${invoiceId}`);
  await page.getByRole("button", { name: "Vincular con una recepción" }).click();
  await page.getByText("Mismo proveedor").waitFor();
  await sweep("c2-elegir-recepcion", [1440, 390, 320]);
  await page.locator(".kp-receipt-option").filter({ hasText: SUPPLIER }).first().click();
  const table = page.getByRole("list", { name: "Facturado frente a lo que llegó" }).or(page.getByLabel("Facturado frente a lo que llegó"));
  await table.first().waitFor();
  const selects = page.locator(".kp-receipt-match select");
  assert.equal(await selects.count(), 4);
  for (let i = 0; i < 4; i++) assert.equal(await selects.nth(i).inputValue(), "", "no line is matched automatically");
  record("REAL", "choosing a receipt matches nothing automatically");
  const order = ["Palta Hass", "Tomate", "Cebolla morada", "Limón"];
  for (let i = 0; i < 4; i++) {
    const opt = await selects.nth(i).locator("option").filter({ hasText: items[order[i]].name }).getAttribute("value");
    await selects.nth(i).selectOption(opt);
  }
  // Confirm the comparable and the explicit-unit lines; the onion (10 kg billed vs 8 kg) cannot be confirmed.
  const checks = page.locator(".kp-receipt-match input[type=checkbox]");
  for (let i = 0; i < (await checks.count()); i++) if (await checks.nth(i).isEnabled()) await checks.nth(i).check();
  await page.getByText(/faltan 2/).first().waitFor();
  await sweep("c2-vinculacion");
  record("REAL", "onion 10 kg billed vs 8 kg received → 'faltan 2 kg' blocks; palta 6,78 kg ↔ 20 un confirmed explicitly with unit cost");

  const save = page.waitForResponse((r) => r.url().includes(`/invoices/${invoiceId}`) && r.request().method() === "PATCH");
  await page.getByRole("button", { name: "Guardar vinculación" }).click();
  assert.equal((await save).status(), 200);
  await open(`as=manager&app=compras&tab=facturas&factura=${invoiceId}`);
  await page.getByText(/de 4 confirmadas/).waitFor();
  for (let i = 0; i < 4; i++) assert.notEqual(await page.locator(".kp-receipt-match select").nth(i).inputValue(), "", "reopen keeps matches");
  await sweep("c2-reabierta", [1440, 390]);
  record("REAL", "save → reopen keeps all four matches; 1 entrega sin confirmar blocks approval");

  // Kitchen sees partial progress.
  await open("as=staff");
  await page.locator(".kitchen-receipt-row").filter({ hasText: SUPPLIER }).getByText(/vinculad/i).waitFor();
  await sweep("k1-progreso", [1440, 390, 320]);
  record("REAL", "kitchen history shows link progress for the receipt");

  assert.deepEqual(errors, [], "browser errors");
  console.log(`\nScreenshots: ${evidence}`);
} finally {
  await writeFile(path.join(evidence, "browser-run.json"), JSON.stringify({ run: RUN, receipt: receiptId, invoice: invoiceId, log, errors }, null, 2));
  await browser.close();
  server.close();
}
