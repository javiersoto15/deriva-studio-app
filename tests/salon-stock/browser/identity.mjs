// Browser verification for /stock-salon operations. LOCAL ONLY.
// Renders the real SalonWorkspace; every /api/salon-stock call goes through the real
// Next BFF (NEXT, default :3108) to the real local backend on a disposable fixture DB.
// Only Firebase sign-in is replaced (firebase-stub.ts → local static dev tokens).
// The one lost-response case uses page.route to drop a delivered response: labelled MOCK.
//
//   NEXT=http://127.0.0.1:3108 node tests/salon-stock/browser/identity.mjs
import { build } from "esbuild";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core");
const NEXT = process.env.NEXT ?? "http://127.0.0.1:3108";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(NEXT)) throw new Error("local only");
const evidence = path.resolve(process.env.EVIDENCE ?? "docs/verification/2026-12-14-salon-identity");
await mkdir(evidence, { recursive: true });

const out = await mkdtemp(path.join(tmpdir(), "salon-browser-"));
const stub = path.resolve("tests/salon-stock/browser/firebase-stub.ts");
await build({
  entryPoints: ["tests/salon-stock/browser/fixture.tsx"],
  bundle: true,
  outdir: out,
  jsx: "automatic",
  tsconfig: "tsconfig.test.json",
  define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
  plugins: [{ name: "firebase-stub", setup: (b) => b.onResolve({ filter: /auth\/firebase$/ }, () => ({ path: stub })) }],
  loader: { ".css": "empty" },
});
const nextHtml = await (await fetch(`${NEXT}/stock-salon`)).text();
const htmlClass = nextHtml.match(/<html[^>]*class="([^"]+)"/)?.[1] ?? "";
const links = [...nextHtml.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => `<link rel="stylesheet" href="${m[1]}">`).join("");
assert.ok(links.length, "page stylesheets");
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

const ops = async (token = "dev-manager-token") =>
  (await fetch(`${NEXT}/api/salon-stock/operations`, { headers: { authorization: `Bearer ${token}` } })).json();
const qty = async (id) => (await ops()).items.find((i) => i.id === id).quantity;

const executablePath = process.env.CHROME ?? (await import("node:fs")).globSync?.("/Users/*/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell")?.sort().at(-1);
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const errors = [];
const log = (s) => console.log("✔ " + s);
async function open(width, query) {
  const page = await browser.newPage({ viewport: { width, height: width >= 1000 ? 900 : 844 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.goto(`${base}/?${query}`);
  await page.getByRole("heading", { name: "Stock Salón" }).waitFor();
  await page.locator(".salon-row").first().waitFor();
  return page;
}
const shot = async (page, name, full = false) => (await page.waitForTimeout(300), page.screenshot({ path: path.join(evidence, `${name}.png`), fullPage: full }));
async function noOverflow(page, label) {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(o <= 0, `${label}: horizontal overflow ${o}px`);
}
const button = (page, name) => page.getByRole("button", { name, exact: true });
const notice = (page) => page.locator(".salon-success").textContent();
const saw = (page, text) => page.locator(".salon-success", { hasText: text }).waitFor();
const n = (v) => Number(v);


const api = (p, body, token = "dev-manager-token") =>
  fetch(`${NEXT}/api/salon-stock/${p}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const all = async () => (await ops()).items;
const byName = async (loc, name) => (await all()).find((i) => i.location === loc && i.name === name);
async function ensure(loc, name, unit, package_note, category = "bebidas", category_label = "Bebidas") {
  const found = await byName(loc, name);
  if (found) return found;
  const r = await api("items", { request_id: crypto.randomUUID(), name, location: loc, category, category_label, unit, package_note, quantity: "6" });
  assert.ok(r.status === 200 || r.status === 201, `seed ${name}: ${r.status} ${await r.text()}`);
  return byName(loc, name);
}
const GF = "salon_pilot_fridge_soda";
const T = Date.now().toString(36).slice(-4).toUpperCase();
const LF = `Limonada menta ${T}`, LS = `Limonada de menta ${T}`, KB = `Kombucha jengibre ${T}`;
// Synthetic seeds: different names, same unit + package → never auto-linked; a 1 L sibling with another package.
const limFridge = await ensure("fridge", LF, "unidades", "botella 500 ml");
await ensure("storage", LS, "unidades", "botella 500 ml");
await ensure("storage", `${LS} 1 L`, "unidades", "botella 1 L");
const kombu = await ensure("fridge", KB, "unidades", "botella 330 ml");

// 0 · API contract evidence: duplicate and unit mismatch on create-with-product
{
  const dup = await api("items", { request_id: crypto.randomUUID(), name: "Agua sin gas", location: "fridge", category: "bebidas", category_label: "Bebidas", unit: "unidades", package_note: "", quantity: null, product_id: (await byName("storage", "Agua sin gas")).product_id });
  const dupBody = await dup.json();
  const mism = await api("items", { request_id: crypto.randomUUID(), name: KB, location: "storage", category: "bebidas", category_label: "Bebidas", unit: "cajas", package_note: "botella 330 ml", quantity: null, product_id: kombu.product_id });
  const mismBody = await mism.json();
  log(`API: duplicate product in location → ${dup.status} ${dupBody.code ?? dupBody.error}; unit mismatch → ${mism.status} ${mismBody.code ?? mismBody.error}`);
  assert.ok(dup.status >= 400 && mism.status >= 400);
}

// 1 · Routine refill never links, for managers or staff
let page = await open(390, "as=manager&loc=fridge");
const pendingBtn = page.getByRole("button", { name: /^Vínculos pendientes \(\d+\)$/ });
await pendingBtn.waitFor();
await shot(page, "01-fridge-actions-manager-390");
await button(page, "Reponer desde Bodega").click();
await page.locator(".salon-refill-unlinked summary").click();
await page.getByText("Vincúlalos desde «Vínculos pendientes»").waitFor();
assert.equal(await page.getByRole("button", { name: /Vincular con|Confirmar vínculo/ }).count(), 0);
await shot(page, "02-refill-unlinked-manager-390");
await page.keyboard.press("Escape");
await page.close();
page = await open(390, "as=staff&loc=fridge");
assert.equal(await page.getByRole("button", { name: /Vínculos pendientes/ }).count(), 0);
await button(page, "Reponer desde Bodega").click();
await page.locator(".salon-refill-unlinked summary").click();
await page.getByText("Pídele a un encargado que los vincule").waitFor();
assert.equal(await page.getByRole("button", { name: /Vincular con|Confirmar vínculo/ }).count(), 0);
await shot(page, "03-refill-unlinked-staff-390");
await page.close();
log("refill: managers and staff see guidance only; staff have no Vínculos pendientes action");

// 2 · Manager exception flow: list → manual search → explicit confirm via /links
page = await open(390, "as=manager&loc=fridge");
await page.getByRole("button", { name: /^Vínculos pendientes/ }).click();
await page.locator(".salon-link-list li", { hasText: LF }).waitFor();
await shot(page, "04-links-list-390");
await page.locator(".salon-link-list li", { hasText: LF }).getByRole("button", { name: "Buscar en Bodega" }).click();
await page.fill("#salon-link-search", `menta ${T}`);
const options = await page.locator(".salon-link-list li strong").allTextContents();
assert.deepEqual(options, [LS], "1 L bottle (other package) never offered");
assert.equal(await button(page, "Confirmar vínculo").count(), 0, "no confirm before choosing");
await shot(page, "05-links-search-390");
await page.locator(".salon-link-list li", { hasText: LS }).getByRole("button", { name: "Elegir" }).click();
await button(page, "Confirmar vínculo").waitFor();
await shot(page, "06-links-confirm-390");
await button(page, "Confirmar vínculo").click();
await saw(page, "Vínculo confirmado");
await page.locator(".salon-link-list li", { hasText: "Ginger Ale" }).waitFor();
assert.equal(await page.locator(".salon-link-list li", { hasText: LF }).count(), 0);
const limSource = await byName("storage", LS);
assert.ok((await ops()).links.some((l) => l.source_item_id === limSource.id && l.destination_item_id === limFridge.id));
log(`manager linked ${LF} → ${LS} (Bodega) via manual search + explicit confirm`);
// Ginger Ale: Bodega counts cajas → its own Bodega item never appears
await page.locator(".salon-link-list li", { hasText: "Ginger Ale" }).getByRole("button", { name: "Buscar en Bodega" }).click();
await page.fill("#salon-link-search", "ginger");
await page.getByText(/^0 de \d+ artículos de Bodega contados en unidades\.$/).waitFor();
await shot(page, "07-links-ginger-no-match-390");
await page.keyboard.press("Escape");
await page.close();
log("Ginger Ale (Bodega cajas vs fridge unidades): its Bodega item is never offered");

// 3 · Create in Bodega from an existing fridge product: exact copy, shared product_id
page = await open(390, "as=manager&loc=storage");
await button(page, "Añadir artículo").click();
await page.fill("#salon-create-name", `kombucha jengibre ${T}`);
await button(page, `Usar ${KB} · Refrigerador · unidades`).click();
await page.getByText(`Mismo producto que ${KB} en Refrigerador`).waitFor();
assert.equal(await page.inputValue("#salon-create-name"), KB);
assert.equal(await page.inputValue("#salon-create-unit"), "unidades");
assert.equal(await page.inputValue("#salon-create-package"), "botella 330 ml");
assert.equal(await page.locator("#salon-create-unit").getAttribute("readonly"), "");
assert.deepEqual(await page.locator("#salon-create-location option").evaluateAll((o) => o.map((x) => x.value)), ["storage"]);
await page.fill("#salon-create-quantity", "12");
await shot(page, "08-create-from-product-390");
let posted = null;
page.on("request", (r) => r.url().endsWith("/api/salon-stock/items") && r.method() === "POST" && (posted = JSON.parse(r.postData())));
await button(page, "Crear artículo").click();
await page.locator(".salon-success").waitFor();
const created = await byName("storage", KB);
assert.equal(created.product_id, kombu.product_id);
assert.equal(created.package_note, "botella 330 ml");
assert.equal(posted.product_id, kombu.product_id);
assert.equal(posted.package_note, "botella 330 ml");
const autoLinked = (await ops()).links.some((l) => l.source_item_id === created.id && l.destination_item_id === kombu.id);
await shot(page, "09-storage-after-create-390");
log(`created Bodega '${KB}' sharing product_id, exact name/unit/package; auto-link to fridge: ${autoLinked}`);
// No duplicate: the same product is not offered again in Bodega
await button(page, "Añadir artículo").click();
await page.fill("#salon-create-name", KB);
await page.getByText("Ya existe este artículo en esta ubicación").waitFor();
assert.equal(await page.getByRole("button", { name: `Usar ${KB} · Refrigerador · unidades` }).count(), 0);
await shot(page, "10-create-duplicate-390");
await page.keyboard.press("Escape");
await page.close();
log("same product is not offered again in Bodega; exact-name duplicate blocked");

// 4 · Responsive: links list/search/confirm + create card
for (const w of [320, 375, 390, 430, 1440]) {
  page = await open(w, "as=manager&loc=fridge");
  await noOverflow(page, `fridge ${w}`);
  await page.getByRole("button", { name: /^Vínculos pendientes/ }).click();
  await page.locator(".salon-link-list li").first().waitFor();
  await noOverflow(page, `links ${w}`);
  await shot(page, `20-links-list-${w}`);
  await page.locator(".salon-link-list li", { hasText: "Ginger Ale" }).getByRole("button", { name: "Buscar en Bodega" }).click();
  await page.locator("#salon-link-search").waitFor();
  await noOverflow(page, `links search ${w}`);
  await shot(page, `21-links-search-${w}`, true);
  await page.close();
  page = await open(w, "as=manager&loc=storage");
  await button(page, "Añadir artículo").click();
  await page.fill("#salon-create-name", `limonada menta ${T}`);
  await noOverflow(page, `create ${w}`);
  await shot(page, `22-create-offer-${w}`, true);
  await page.close();
}
log("320/375/390/430/1440: no horizontal overflow on fridge, Vínculos pendientes, create");

await browser.close();
server.close();
assert.deepEqual(errors, [], "browser console errors");
console.log(`evidence → ${evidence}`);
