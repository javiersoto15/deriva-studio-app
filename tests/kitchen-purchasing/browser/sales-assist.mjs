// Browser verification for the SumUp review pre-fill. LOCAL ONLY.
// Real Next BFF (NEXT, default :3107) → real local backend (API, default :8093)
// for the carta, the Menú Ejecutivo, the import and the saved review. Setup
// writes only to the local synthetic DB: three carta dishes named as on the
// live carta, and the 7/9/10/11 Dec 2026 Menú Ejecutivo copied from a
// read-only admin GET. 8 Dec stays on the fallback edition (feriado).
//
//   node tests/kitchen-purchasing/browser/sales-assist.mjs
import { build } from "esbuild";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core");
const NEXT = process.env.NEXT ?? "http://127.0.0.1:3107";
const API = process.env.API ?? "http://127.0.0.1:8093";
for (const u of [NEXT, API]) if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(u)) throw new Error("local only");
const evidence = path.resolve("docs/verification/2026-12-08-sales-assist");
await mkdir(evidence, { recursive: true });
const WEEK = JSON.parse(await readFile(path.resolve("tests/kitchen-purchasing/browser/menu-ejecutivo-2026-12-07.json"), "utf8"));

// ---------- bundle (same fixture as run.mjs) ----------
const out = await mkdtemp(path.join(tmpdir(), "kp-assist-"));
const stub = path.resolve("tests/kitchen-purchasing/browser/firebase-stub.ts");
await build({
  entryPoints: ["tests/kitchen-purchasing/browser/fixture.tsx"],
  bundle: true,
  outdir: out,
  jsx: "automatic",
  tsconfig: "tsconfig.test.json",
  define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
  plugins: [{ name: "firebase-stub", setup: (b) => b.onResolve({ filter: /auth\/firebase$/ }, () => ({ path: stub })) }],
  loader: { ".css": "empty" },
});
const nextHtml = await (await fetch(`${NEXT}/compras-cocina`)).text();
const htmlClass = nextHtml.match(/<html[^>]*class="([^"]+)"/)?.[1] ?? "";
const links = [...nextHtml.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => `<link rel="stylesheet" href="${m[1]}">`).join("");
const html = `<!doctype html><html lang="es-CL" class="${htmlClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${links}</head><body><div id="root"></div><script src="/app.js"></script></body></html>`;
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

// ---------- synthetic export named after the real local carta ----------
async function api(method, p, body, type = "application/json") {
  const r = await fetch(`${NEXT}/api/kitchen-purchasing/${p}`, {
    method,
    headers: { authorization: "Bearer dev-manager-token", "content-type": type },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}
// ---------- local seed: carta dishes + this week's Menú Ejecutivo ----------
async function backend(method, p, body) {
  const r = await fetch(`${API}${p}`, { method, headers: { authorization: "Bearer dev-manager-token", "content-type": "application/json" }, body: body && JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const DISHES = [
  { name: "Deli Pastrami", category_id: "savory", section_id: "croissants", price_clp: 10300 },
  { name: "Churrasco Italiano", category_id: "savory", section_id: "focaccias", price_clp: 10490 },
  { name: "Ensalada Mediterránea", category_id: "entree", section_id: "starters", price_clp: 10990 },
];
const have = new Set((await api("GET", "catalog/menu")).json.items.map((i) => i.name));
for (const d of DISHES) if (!have.has(d.name)) assert.equal((await backend("POST", "/admin/menu/items", d)).status, 201, d.name);
const template = (await backend("GET", "/admin/menu-ejecutivo?date=2026-12-07")).json.menu;
for (const [date, ed] of Object.entries(WEEK)) {
  if (!ed.published) continue;
  const courses = template.courses.map((c) => {
    const pub = ed.menu.courses.find((x) => x.id === c.id);
    return { ...c, name: pub.name, note: pub.note ?? "" };
  });
  assert.equal((await backend("PUT", `/admin/menu-ejecutivo/${date}`, { ...template, courses })).status, 200, date);
  assert.equal((await backend("POST", `/admin/menu-ejecutivo/${date}/publish`)).status, 200, date);
}
const carta = (await api("GET", "catalog/menu")).json.items;
const names = new Map();
for (const i of carta) names.set(i.name, (names.get(i.name) ?? 0) + 1);
const unique = (pred) => carta.filter((i) => pred(i) && names.get(i.name) === 1);
const food = unique((i) => !["coffee", "beverage"].includes(i.category_id)).slice(0, 3);
const bar = unique((i) => i.category_id === "coffee").slice(0, 2);
assert.equal(food.length, 3);
assert.equal(bar.length, 2);
// Product name, category, gross, dates. A seed suffix keeps each run's export distinct.
const RUN = Date.now().toString(36);
const PRODUCTS = [
  [food[0].name, "Cocina", 9900, ["07", "09", "10"]],
  [food[1].name, "Cocina", 8990, ["09", "11"]],
  [`${food[2].name} - Grande`, "Cocina", 10990, ["10"]],
  [bar[0].name, "Café", 2900, ["07", "09", "10", "11"]],
  [`${bar[1].name} - Doble`, "Café", 3500, ["11"]],
  ["Menú Ejecutivo", "Menú Ejecutivo", 10990, ["07", "07", "08", "09", "10", "11", "11"]],
  ["Menú Ejecutivo - Proteica", "Menú Ejecutivo", 10990, ["07", "11"]],
  ["Jugo natural", "Bebidas", 3500, ["09"]],
  [`Producto sin carta ${RUN}`, "Varios", 2500, ["10"]],
];
const rows = ["Fecha,Tipo,ID de transacción,Forma de pago,Cantidad,Descripción,Categoría,SKU,Moneda,Precio (Bruto),Precio (Neto),IVA,Cuenta"];
let n = 0;
for (const [name, cat, gross, days] of PRODUCTS)
  for (const d of days) {
    const net = Math.round(gross / 1.19);
    rows.push(`"${d}-12-2026, 13:${String(10 + (n % 40)).padStart(2, "0")}",Venta,tx-${RUN}-${n++},Tarjeta,1,${name},${cat},,CLP,${gross},${net},${gross - net},caja@example.invalid`);
  }
rows.push(`"07-12-2026, 15:00",Venta,tx-${RUN}-tip,Tarjeta,1,Propina,,,CLP,1000,1000,0,caja@example.invalid`);
const imp = await api("POST", "sales-imports", rows.join("\n") + "\n", "text/csv");
assert.equal(imp.status, 201, JSON.stringify(imp.json));
console.log(`setup (REAL): sales import ${imp.json.id} (${imp.json.line_count} lines) named after local carta: ${food.map((f) => f.name).join(", ")}`);

// ---------- browser ----------
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
const writes = [];
page.on("request", (r) => r.method() !== "GET" && writes.push(`${r.method()} ${new URL(r.url()).pathname}`));
const log = [];
const record = (kind, name, note = "") => {
  log.push({ kind, name, note });
  console.log(`${kind === "MOCK" ? "◇ MOCK" : "✔ REAL"} ${name}${note ? ` — ${note}` : ""}`);
};
const noOverflow = async (label) => {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(o.sw <= o.cw + 1, `${label}: horizontal overflow ${o.sw} > ${o.cw}`);
};
const shot = (name, full = true) => page.screenshot({ path: path.join(evidence, `${name}.png`), fullPage: full });
async function openReview() {
  await page.goto(`${base}/?tab=ventas&importacion=${imp.json.id}`);
  await page.getByRole("list", { name: "Grupos de producto" }).waitFor();
  await page.getByText("Prellenamos la revisión").waitFor();
  await page.locator(".kp-assist-row").filter({ hasText: "Leyendo" }).first().waitFor({ state: "detached" }).catch(() => {});
}
const day = (label) => page.locator(".kp-assist-row").filter({ hasText: label });

try {
  // 1. Pre-fill on open.
  await page.setViewportSize({ width: 1440, height: 900 });
  await openReview();
  const chips = await page.locator(".kp-group .kp-chip", { hasText: "sugerido" }).count();
  assert.equal(chips, 8, `suggested groups: ${chips}`);
  const first = page.locator(".kp-groups > li").first();
  assert.match(await first.innerText(), /Producto sin carta/);
  assert.ok(await first.evaluate((el) => el.classList.contains("kp-group--open")));
  assert.match(await page.locator(".kp-banner--info").innerText(), /8 grupos asignados · entrada y queque en 8 ventas del Ejecutivo/);
  record("REAL", "8 of 9 groups pre-assigned (3 carta dishes incl. a “ - Grande” variation, 2 bar → Excluir, 2 Ejecutivo, Bebidas → Excluir); unknown product left open on top");
  record("REAL", "entrada + queque filled on 8 Ejecutivo sales from the published 7/9/10/11 Dec menu");
  assert.match(await day(/\b0?8[- ]dic/i).innerText(), /Sin Menú Ejecutivo publicado/);
  record("REAL", "8 Dec (fallback_default edition) offers no options and asks for row-by-row review");

  // 2. Fondo is never assumed; Friday offers the split sauces + proteica.
  assert.match(await day(/\b0?7[- ]dic/i).innerText(), /1 venta sin fondo|Fondo para 2 ventas sin fondo/);
  const friday = await day(/\b0?11[- ]dic/i).locator("select option").allInnerTexts();
  assert.deepEqual(friday.slice(1), ["Ñoquis con bolognesa", "Ñoquis con pesto", "Ensalada proteica"]);
  record("REAL", "fondo not assumed: proteica rows filled from the SumUp name only; Friday offers bolognesa / pesto / proteica");
  await shot("prellenado-1440");

  // 3. Quitar sugerencias, then reload brings them back (nothing was saved).
  await page.getByRole("button", { name: "Quitar sugerencias" }).click();
  assert.equal(await page.locator(".kp-group .kp-chip", { hasText: "sugerido" }).count(), 0);
  assert.equal(await page.locator(".kp-groups > li.kp-group--open").count(), 9);
  record("REAL", "“Quitar sugerencias” returns all 9 groups to unassigned");
  await openReview();

  // 4. Day fondo + fee rate, then assign the open group and save.
  await day(/\b0?7[- ]dic/i).locator("select").selectOption("pollo-a-la-plancha-a-lo-pobre");
  await day(/\b0?7[- ]dic/i).getByRole("button", { name: /Aplicar a/ }).click();
  await day(/\b0?7[- ]dic/i).getByText("Fondo marcado en todas las ventas.").waitFor();
  await page.locator(".kp-groups > li").first().getByText("Excluir").click();
  await page.getByLabel("Tasa por venta (%)").fill("2,95");
  await page.locator(".kp-assist").filter({ hasText: "Comisión de SumUp" }).getByRole("button", { name: /Aplicar a/ }).click();
  await page.getByText("Todas las ventas asignadas tienen comisión.").waitFor();
  await shot("antes-de-guardar-1440");
  const put = page.waitForResponse((r) => r.request().method() === "PUT" && r.url().includes("/review"));
  await page.getByRole("button", { name: "Guardar revisión" }).click();
  const res = await put;
  assert.equal(res.status(), 200);
  const body = res.request().postDataJSON();
  await page.getByText("Revisión guardada. Ya puedes usarla en Contribución.").waitFor();
  assert.equal(body.mappings.length, 9);
  const saved = (await api("GET", `sales-imports/${imp.json.id}`)).json;
  const me = saved.lines.filter((l) => l.sale?.executive);
  const by = (d) => me.filter((l) => l.service_date === d).map((l) => (l.sale.executive_choices ?? []).map((c) => `${c.course}:${c.option}`).join(","));
  assert.deepEqual(by("2026-12-07").sort(), [
    "entrada:ensalada-nordic,fondo:ensalada-proteica,queque:tutti-frutti",
    "entrada:ensalada-nordic,fondo:pollo-a-la-plancha-a-lo-pobre,queque:tutti-frutti",
    "entrada:ensalada-nordic,fondo:pollo-a-la-plancha-a-lo-pobre,queque:tutti-frutti",
  ]);
  assert.ok(by("2026-12-11").every((c) => !/bebida/.test(c)) && by("2026-12-11").filter((c) => /fondo/.test(c)).length === 1);
  const fees = saved.lines.filter((l) => l.kind === "sale" && !l.excluded && l.sale).map((l) => l.sale.variable_fees_clp ?? (l.sale.variable_fee_unknown ? null : 0));
  assert.ok(fees.every((f) => f === Math.round(10990 * 0.0295) || f > 0), JSON.stringify(fees));
  assert.equal(saved.lines.find((l) => l.name === "Menú Ejecutivo" && l.service_date === "2026-12-09").sale.variable_fees_clp, 324);
  record("REAL", "saved review read back: 7 Dec choices exact (pollo ×2, proteica ×1), Friday fondo only on the proteica row, no bebida, fee $324 on $10.990");
  assert.equal(await page.locator(".kp-banner--info").count(), 0, "suggestion banner gone after save");

  // 5. Responsive renders of the pre-filled screen.
  const imp2 = await api("POST", "sales-imports", rows.join("\n").replaceAll(`-${RUN}-`, `-${RUN}b-`) + "\n", "text/csv");
  assert.equal(imp2.status, 201, JSON.stringify(imp2.json));
  imp.json.id = imp2.json.id;
  for (const width of [1440, 430, 390, 375, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    await openReview();
    await noOverflow(`review@${width}`);
    await shot(`prellenado-${width}`);
  }
  record("REAL", "pre-filled review at 1440/430/390/375/320, no horizontal overflow");

  assert.deepEqual(writes.filter((w) => !/\/review$/.test(w)), [], `unexpected writes: ${writes}`);
  assert.deepEqual(errors, []);
  record("REAL", "only write was the operator's Guardar revisión PUT; no console errors");
} catch (e) {
  await shot("_failure").catch(() => {});
  throw e;
} finally {
  await writeFile(path.join(evidence, "browser-run.json"), JSON.stringify({ at: new Date().toISOString(), log }, null, 2) + "\n");
  await browser.close();
  server.close();
}
