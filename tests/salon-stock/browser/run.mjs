// Browser verification for /stock-salon operations. LOCAL ONLY.
// Renders the real SalonWorkspace; every /api/salon-stock call goes through the real
// Next BFF (NEXT, default :3108) to the real local backend on a disposable fixture DB.
// Only Firebase sign-in is replaced (firebase-stub.ts → local static dev tokens).
// The one lost-response case uses page.route to drop a delivered response: labelled MOCK.
//
//   NEXT=http://127.0.0.1:3108 node tests/salon-stock/browser/run.mjs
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
const evidence = path.resolve(process.env.EVIDENCE ?? "docs/verification/2026-12-14-salon-refill");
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

const W = "salon_pilot_fridge_water", T = "salon_pilot_fridge_tonic", G = "salon_pilot_fridge_soda";
const SW = "salon_pilot_storage_water", ST = "salon_pilot_storage_tonic", SC = "salon_pilot_storage_clean", CC = "salon_pilot_cleaning_clean";
const api = (p, body, token = "dev-manager-token") =>
  fetch(`${NEXT}/api/salon-stock/${p}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const item = async (id) => (await ops()).items.find((i) => i.id === id);
const row = (page, name) => page.locator(".salon-refill-row", { has: page.getByText(name, { exact: true }) });
async function fill(page, name, before, quantity) {
  const r = row(page, name);
  await r.getByLabel("Quedan antes de reponer").fill(before);
  await r.getByLabel("Traes de Bodega").fill(quantity);
}
{ // keep the disposable fixture rerunnable: top Bodega up through the real BFF
  for (const id of [SW, ST, SC]) {
    const cur = await item(id);
    if (Number(cur.quantity) < 24) {
      const r = await api("supply-receipts", { request_id: crypto.randomUUID(), item_id: id, quantity: "24", expected_revision: cur.revision, document_reference: "fixture top-up" });
      assert.equal(r.status, 200);
    }
  }
}

// 0 · Access: no token / member token never reach refill
{
  const body = { request_id: crypto.randomUUID(), rows: [] };
  const anon = await fetch(`${NEXT}/api/salon-stock/refills/preview`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.equal(anon.status, 401);
  const member = await api("refills/preview", body, "dev-member-token");
  assert.ok([401, 403].includes(member.status), `member → ${member.status}`);
  const empty = await api("refills/preview", body);
  assert.equal(empty.status, 400);
  log(`access: anonymous 401, member ${member.status}, empty rows 400 (real backend)`);
}

// 1 · Baseline fridge count: Agua 10, Tónica 6
let page = await open(390, "as=manager&loc=fridge");
await button(page, "Contar refrigerador").waitFor();
await button(page, "Reponer desde Bodega").waitFor();
assert.equal(await button(page, "Registrar retiro").count(), 0);
await shot(page, "01-fridge-actions-390");
await button(page, "Contar refrigerador").click();
await page.fill(`#count-${W}`, "10");
await page.fill(`#count-${T}`, "6");
await button(page, "Revisar 2 conteos").click();
await page.locator(".salon-lanes").waitFor();
await button(page, "Guardar 2 conteos").click();
await saw(page, "Conteo guardado: 2 artículos");
assert.equal(await qty(W), "10");
log("baseline count saved: Agua 10, Tónica 6");

// 2 · Refill editor: manager links Agua + Tónica from the unlinked list; Ginger Ale unit mismatch has no option
await button(page, "Reponer desde Bodega").click();
await page.locator(".salon-refill").waitFor();
await page.locator(".salon-refill-unlinked summary").click();
await page.locator(".salon-refill-unlinked li", { hasText: "Ginger Ale" })
  .getByText("No hay un artículo de Bodega con el mismo nombre y unidad.").waitFor();
await shot(page, "02-refill-unlinked-manager-390");
for (const name of ["Agua sin gas", "Tónica"]) {
  if (await row(page, name).count()) continue;
  const link = button(page, `Vincular con ${name} (Bodega)`);
  if (!(await link.isVisible())) await page.locator(".salon-refill-unlinked summary").click();
  await link.click();
  await row(page, name).waitFor();
}
assert.equal((await ops()).links.filter((l) => [W, T].includes(l.destination_item_id)).length, 2);
const sw0 = Number(await qty(SW)), st0 = Number(await qty(ST));
await row(page, "Agua sin gas").waitFor();
// fields start blank
assert.equal(await row(page, "Agua sin gas").getByLabel("Quedan antes de reponer").inputValue(), "");
assert.equal(await row(page, "Agua sin gas").getByLabel("Traes de Bodega").inputValue(), "");
await shot(page, "03-refill-entry-blank-390");
log("manager linked Agua + Tónica from the refill editor; Ginger Ale (cajas↔unidades) offered no link; fields blank");

// 3 · Validation: missing 'quedan', insufficient Bodega, Usar N
await fill(page, "Tónica", "", "4");
await row(page, "Tónica").getByText("Anota cuántas quedan antes de reponer").waitFor();
await fill(page, "Agua sin gas", "3", String(sw0 + 6));
await page.getByText(`Bodega tiene ${sw0}; pediste ${sw0 + 6}.`).waitFor();
assert.equal(await page.locator(".salon-submit").isDisabled(), true);
await shot(page, "04-refill-entry-errors-390");
await button(page, `Usar ${sw0}`).click();
assert.equal(await row(page, "Agua sin gas").getByLabel("Traes de Bodega").inputValue(), String(sw0));
await fill(page, "Agua sin gas", "3", "6");
await fill(page, "Tónica", "0", "4");
await row(page, "Agua sin gas").locator(".salon-refill-after strong", { hasText: "9" }).waitFor();
await shot(page, "05-refill-entry-ready-390");
log(`blank 'quedan' blocks; ${sw0 + 6}>${sw0} insufficient caught; Usar ${sw0}; 0 quedan accepted`);

// 4 · Server preview: fridge final, Bodega before→after, salida observada
await button(page, "Revisar 2 reposiciones").click();
await page.locator(".salon-lanes--refill").waitFor();
const cell = (name, label) =>
  page.locator(".salon-lane", { hasText: name }).locator(`[aria-label="${label}"]`).textContent();
assert.equal(await cell("Agua sin gas", "Quedaban"), "3");
assert.equal(await cell("Agua sin gas", "Traes"), "+6");
assert.equal(await cell("Agua sin gas", "Refri queda"), "9");
assert.equal((await cell("Agua sin gas", "Bodega")).replace(/\s+/g, " "), `${sw0} → ${sw0 - 6}`);
assert.equal(await cell("Agua sin gas", "Salida observada"), "7");
assert.equal(await cell("Tónica", "Salida observada"), "6");
assert.equal(await qty(W), "10", "preview writes nothing");
await shot(page, "06-refill-review-390", true);
await button(page, "Confirmar reposición de 2 productos").click();
await saw(page, "Reposición registrada: 2 productos");
assert.equal(await qty(W), "9");
assert.equal(Number(await qty(SW)), sw0 - 6);
assert.equal(await qty(T), "4");
assert.equal(Number(await qty(ST)), st0 - 4);
const obsW = (await ops()).observations.filter((o) => o.item_id === W).map((o) => o.quantity);
assert.ok(obsW.includes("3"), "pre-refill observation recorded");
await shot(page, "07-refill-done-390");
log(`refill 2 rows: Agua 10→(3 left)→9, Bodega ${sw0}→${sw0 - 6}, salida 7; Tónica (0 left)+4=4, salida 6`);

// 5 · Next count: refill shows as +6 repuesto from the 3 observation
await button(page, "Contar refrigerador").click();
await page.fill(`#count-${W}`, "8");
await button(page, "Revisar 1 conteo").click();
await page.locator(".salon-lane.is-ok").waitFor();
assert.match(await page.locator(".salon-lane.is-ok").innerText(), /\+6/);
assert.equal(await page.locator(".salon-lane.is-ok strong[aria-label='Salida observada']").textContent(), "1");
await shot(page, "08-count-after-refill-390");
await button(page, "Guardar conteo").click();
await saw(page, "Conteo guardado: 1 artículo");
log("next count: Antes 3 + Repuesto 6 − Ahora 8 = Salida 1");

// 6 · Stale revision between preview and confirm → conflict, drafts kept
await button(page, "Reponer desde Bodega").click();
await fill(page, "Agua sin gas", "8", "2");
await button(page, "Revisar reposición").click();
await page.locator(".salon-lanes--refill").waitFor();
{
  const w = await item(W);
  const r = await api("counts", { request_id: crypto.randomUUID(), rows: [{ item_id: W, quantity: "8", expected_revision: w.revision }] }, "dev-staff-token");
  assert.equal(r.status, 200);
}
await button(page, "Confirmar reposición").click();
await page.getByText("Cambió mientras reponías").waitFor();
assert.equal(await row(page, "Agua sin gas").getByLabel("Quedan antes de reponer").inputValue(), "8");
await shot(page, "09-refill-stale-390");
assert.equal(await qty(W), "8");
log("revision conflict between preview and confirm: nothing written, drafts kept, back to entry");
await page.keyboard.press("Escape");
await page.close();

// 7 · Lost response → same request retried → replayed (MOCK: response dropped after delivery)
page = await open(390, "as=staff&loc=fridge");
await button(page, "Reponer desde Bodega").click();
const sw1 = Number(await qty(SW)), w1 = Number(await qty(W));
await fill(page, "Agua sin gas", String(w1), "2");
await button(page, "Revisar reposición").click();
await page.locator(".salon-lanes--refill").waitFor();
let sent = null;
await page.route("**/api/salon-stock/refills", async (route) => {
  sent = route.request().postData();
  await route.fetch();
  await route.abort("failed");
});
await button(page, "Confirmar reposición").click();
await page.getByText("Operación sin confirmar").waitFor();
await shot(page, "10-refill-uncertain-retry-390");
await page.unroute("**/api/salon-stock/refills");
let retried = null;
page.on("request", (r) => r.url().endsWith("/api/salon-stock/refills") && (retried = r.postData()));
await button(page, "Reintentar la misma operación").click();
await saw(page, "Ya estaba guardado");
assert.equal(retried, sent, "retry must resend the identical payload");
assert.equal(Number(await qty(SW)), sw1 - 2);
assert.equal(Number(await qty(W)), w1 + 2);
log(`MOCK lost response (staff): identical payload replayed; Bodega moved once ${sw1}→${sw1 - 2}, fridge ${w1}→${w1 + 2}`);

// 8 · Refresh failure after confirm keeps FINAL balances (MOCK: list GET fails once)
await button(page, "Reponer desde Bodega").click();
const w2 = Number(await qty(W));
await fill(page, "Agua sin gas", "1", "3");
await button(page, "Revisar reposición").click();
await page.locator(".salon-lanes--refill").waitFor();
await page.route(/\/api\/salon-stock(\?.*)?$/, (route) => route.request().method() === "GET" ? route.abort("failed") : route.continue());
await button(page, "Confirmar reposición").click();
await page.getByText("La operación quedó registrada").waitFor();
await page.unroute(/\/api\/salon-stock(\?.*)?$/);
const fridgeRow = await page.locator(".salon-row", { hasText: "Agua sin gas" }).first().innerText();
assert.match(fridgeRow, /\b4\b/, `fridge row shows final 1+3=4, got: ${fridgeRow}`);
assert.equal(await qty(W), "4");
await shot(page, "11-refill-refresh-failed-final-390");
log(`MOCK refresh failure: fridge row shows final 4 (not the pre-refill 1) — w was ${w2}`);
await page.close();

// 9 · Staff sees guidance, no link power, for unlinked fridge items
page = await open(390, "as=staff&loc=fridge");
await button(page, "Reponer desde Bodega").click();
await page.locator(".salon-refill-unlinked summary").click();
await page.getByText("un encargado debe vincularlos").waitFor();
assert.equal(await page.getByRole("button", { name: /Vincular con/ }).count(), 0);
await shot(page, "12-refill-staff-unlinked-390");
await page.close();
log("staff: unlinked Ginger Ale shows manager guidance, no link button");

// 10 · Cleaning transfer unchanged: Bodega → Limpieza via /transfers
page = await open(390, "as=manager&loc=storage");
await button(page, "Reponer refrigerador").waitFor();
await button(page, "Reponer Limpieza").click();
await page.selectOption("#transfer-source", SC);
if (!(await ops()).links.some((l) => l.destination_item_id === CC)) {
  await page.locator(".salon-candidate-item", { hasText: "Detergente" }).getByRole("button", { name: "Confirmar vínculo" }).click();
  await saw(page, "Vínculo confirmado");
}
const sc0 = Number(await qty(SC)), cc0 = Number(await qty(CC));
await page.fill("#transfer-quantity", "2");
await page.locator(".salon-pair").waitFor();
await shot(page, "13-cleaning-transfer-390");
let transferHit = false;
page.on("request", (r) => r.url().endsWith("/api/salon-stock/transfers") && (transferHit = true));
await button(page, "Confirmar reposición").click();
await saw(page, "Reposición registrada");
assert.ok(transferHit, "cleaning uses /transfers");
assert.equal(Number(await qty(SC)), sc0 - 2);
assert.equal(Number(await qty(CC)), cc0 + 2);
await button(page, "Reponer Limpieza").click();
await page.selectOption("#transfer-source", SW);
await page.getByText("Este artículo va al refrigerador").waitFor();
assert.equal(await page.locator("#transfer-quantity").count(), 0);
await page.keyboard.press("Escape");
await page.close();
log(`cleaning transfer via /transfers: Detergente Bodega ${sc0}→${sc0 - 2}, Limpieza ${cc0}→${cc0 + 2}; fridge products redirected to refill`);

// 11 · Responsive sweep: entry with error + review
for (const w of [320, 375, 390, 430, 1440]) {
  page = await open(w, "as=manager&loc=fridge");
  await noOverflow(page, `list ${w}`);
  await shot(page, `20-fridge-list-${w}`);
  await button(page, "Reponer desde Bodega").click();
  await fill(page, "Agua sin gas", "2", "6");
  await fill(page, "Tónica", "", "3");
  await noOverflow(page, `entry ${w}`);
  await shot(page, `21-refill-entry-${w}`);
  await fill(page, "Tónica", "1", "3");
  await button(page, "Revisar 2 reposiciones").click();
  await page.locator(".salon-lanes--refill").waitFor();
  await noOverflow(page, `review ${w}`);
  await shot(page, `22-refill-review-${w}`, true);
  await page.close();
}
log("320/375/390/430/1440: no horizontal overflow on list, refill entry, review");

await browser.close();
server.close();
assert.deepEqual(errors, [], "browser console errors");
console.log(`evidence → ${evidence}`);
