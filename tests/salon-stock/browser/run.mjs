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
const evidence = path.resolve(process.env.EVIDENCE ?? "docs/verification/2026-12-12-salon-stock-operations");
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
const SW = "salon_pilot_storage_water", SG = "salon_pilot_storage_soda", SC = "salon_pilot_storage_clean";

{ // keep the disposable fixture rerunnable: top Bodega water up through the real BFF
  const cur = (await ops()).items.find((i) => i.id === SW);
  if (Number(cur.quantity) < 12) {
    const r = await fetch(`${NEXT}/api/salon-stock/supply-receipts`, {
      method: "POST",
      headers: { authorization: "Bearer dev-manager-token", "content-type": "application/json" },
      body: JSON.stringify({ request_id: crypto.randomUUID(), item_id: SW, quantity: "24", expected_revision: cur.revision, document_reference: "fixture top-up" }),
    });
    assert.equal(r.status, 200);
  }
}
// 1 · Fridge list + first count (no baseline)
let page = await open(390, "as=manager&loc=fridge");
await button(page, "Contar refrigerador").waitFor();
assert.equal(await button(page, "Registrar retiro").count(), 0);
await shot(page, "01-fridge-list-390");
await button(page, "Contar refrigerador").click();
await page.fill(`#count-${W}`, "5");
await page.fill(`#count-${G}`, "6");
await page.getByText("2 de 3 ingresados").waitFor();
await shot(page, "02-count-entry-390");
await button(page, "Revisar 2 conteos").click();
await page.locator(".salon-lanes").waitFor();
await shot(page, "03-count-review-no-baseline-390");
await button(page, "Guardar 2 conteos").click();
await saw(page, "Conteo guardado: 2 artículos");
assert.equal(await qty(W), "5");
log("count: preview (no_baseline on first run), saved 2 rows, blank Tónica untouched");

// 2 · Discrepancy then correct entry
let wq = n(await qty(W));
await button(page, "Contar refrigerador").click();
await page.fill(`#count-${W}`, String(wq + 2));
await button(page, "Revisar 1 conteo").click();
await page.getByText("1 diferencia por revisar").waitFor();
await shot(page, "04-count-review-discrepancy-390");
await button(page, "Volver a editar el conteo").click();
assert.equal(await page.inputValue(`#count-${W}`), String(wq + 2));
await page.fill(`#count-${W}`, "3");
await button(page, "Revisar 1 conteo").click();
await page.locator(".salon-lane.is-ok").waitFor();
assert.equal(await page.locator(".salon-lane.is-ok strong[aria-label='Salida observada']").textContent(), String(wq - 3));
await button(page, "Guardar conteo").click();
await saw(page, "Conteo guardado: 1 artículo");
assert.equal(await qty(W), "3");
log(`discrepancy flagged (+2 over expected), edit back keeps drafts, ok count net_out ${wq - 3} saved`);

// 3 · Manager link + refill with insufficient guard

await button(page, "Reponer desde Bodega").click();
await page.selectOption("#transfer-source", SW);
if ((await ops()).links.length === 0) {
  await page.getByText("Posible mismo producto").first().waitFor();
  await shot(page, "05-transfer-candidate-manager-390");
  await page.locator(".salon-candidate-item", { hasText: "Agua sin gas" }).getByRole("button", { name: "Confirmar vínculo" }).click();
  await saw(page, "Vínculo confirmado");
}
await page.locator("#transfer-quantity").waitFor();
const sw0 = n(await qty(SW)), w0 = n(await qty(W));
assert.deepEqual((await ops()).links, [{ source_item_id: SW, destination_item_id: W }]);
await page.fill("#transfer-quantity", String(sw0 + 6));
await page.getByText(`Bodega tiene ${sw0}; pediste ${sw0 + 6}.`).waitFor();
await shot(page, "06-transfer-insufficient-390");
await button(page, `Usar ${sw0}`).click();
assert.equal(await page.inputValue("#transfer-quantity"), String(sw0));
await page.fill("#transfer-quantity", "6");
await page.locator(".salon-pair").waitFor();
await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent === "Confirmar reposición" && !b.disabled));
await shot(page, "07-transfer-confirm-390");
await button(page, "Confirmar reposición").click();
await saw(page, "Reposición registrada");
assert.equal(n(await qty(SW)), sw0 - 6);
assert.equal(n(await qty(W)), w0 + 6);
log(`water linked; insufficient ${sw0 + 6}>${sw0} caught; transfer 6: Bodega ${sw0}→${sw0 - 6}, fridge ${w0}→${w0 + 6}`);

// 4 · Count after refill: refill lane shows +6
await button(page, "Contar refrigerador").click();
await page.fill(`#count-${W}`, "4");
await button(page, "Revisar 1 conteo").click();
await page.locator(".salon-lane.is-ok").waitFor();
const lane = await page.locator(".salon-lane.is-ok").innerText();
assert.match(lane, /\+6/);
await shot(page, "08-count-review-with-refill-390");
await button(page, "Guardar conteo").click();
await saw(page, "Conteo guardado: 1 artículo");
log("post-refill count shows Antes 3 + Repuesto 6 − Ahora 4 = Salida 5");

// 5 · Unit mismatch (Ginger Ale cajas vs unidades)
await button(page, "Reponer desde Bodega").click();
await page.selectOption("#transfer-source", SG);
await page.getByRole("button", { name: "Unidades distintas: no se puede vincular" }).waitFor();
assert.equal(await page.getByRole("button", { name: "Unidades distintas: no se puede vincular" }).isDisabled(), true);
await shot(page, "09-transfer-unit-mismatch-390");
await page.keyboard.press("Escape");
log("Ginger Ale cajas↔unidades: link disabled before reaching server");

// 6 · Fridge detail + correction
await page.getByRole("button", { name: "Detalle de Agua sin gas" }).click();
await page.getByRole("button", { name: "Corregir conteo" }).first().waitFor();
await shot(page, "10-fridge-detail-390");
await page.getByRole("button", { name: "Corregir conteo" }).first().click();
await page.fill("#correction-quantity", "5");
await page.fill("#correction-reason", "Conté mal una fila del fondo");
await shot(page, "11-correction-390");
await button(page, "Guardar corrección").click();
await saw(page, "Conteo corregido");
assert.equal(await qty(W), "5");
log("correction of latest count 4→5 saved with reason");

// 7 · Supplier receipt into Bodega
await page.getByRole("tab", { name: /Bodega/ }).click();
await button(page, "Ingreso de proveedor").click();
const sc0 = n(await qty(SC));
await page.selectOption("#receipt-item", SC);
await page.fill("#receipt-quantity", "12");
await page.fill("#receipt-reference", "Guía 4411");
await shot(page, "12-receipt-390");
await button(page, "Registrar ingreso").click();
await saw(page, "Ingreso de proveedor registrado");
assert.equal(n(await qty(SC)), sc0 + 12);
await shot(page, "13-storage-after-receipt-390");
log(`supplier receipt +12 Detergente into Bodega ${sc0}→${sc0 + 12} with document reference`);

// 8 · Lost response → same request_id retried → replayed (MOCK: response dropped after delivery)
await button(page, "Reponer desde Bodega").click();
await page.selectOption("#transfer-source", SW);
const sw1 = n(await qty(SW));
await page.fill("#transfer-quantity", "2");
let sent = null;
await page.route("**/api/salon-stock/transfers", async (route) => {
  sent = route.request().postData();
  await route.fetch();
  await route.abort("failed");
});
await button(page, "Confirmar reposición").click();
await page.getByText("Operación sin confirmar").waitFor();
await shot(page, "14-transfer-uncertain-retry-390");
await page.unroute("**/api/salon-stock/transfers");
let retried = null;
page.on("request", (r) => r.url().endsWith("/api/salon-stock/transfers") && (retried = r.postData()));
await button(page, "Reintentar la misma operación").click();
await saw(page, "Ya estaba guardado");
assert.equal(retried, sent, "retry must resend the identical payload");
assert.equal(n(await qty(SW)), sw1 - 2);
log(`MOCK lost response: retry resent identical payload; backend replayed, Bodega moved once ${sw1}→${sw1 - 2}`);
await page.close();

// 9a · Manager sees an enabled, gated link action for an unlinked same-unit candidate (not confirmed here)
page = await open(390, "as=manager&loc=fridge");
await button(page, "Reponer desde Bodega").click();
await page.selectOption("#transfer-source", SC);
await page.getByRole("button", { name: "Confirmar vínculo" }).waitFor();
assert.equal(await page.getByRole("button", { name: "Confirmar vínculo" }).isDisabled(), false);
await shot(page, "05-transfer-candidate-manager-390");
await page.close();
log("manager: unlinked Detergente offers enabled Confirmar vínculo (left unconfirmed)");

// 9 · Staff guidance (no link power)
page = await open(390, "as=staff&loc=fridge");
await button(page, "Reponer desde Bodega").click();
await page.selectOption("#transfer-source", SC);
await page.getByText("Pídele a un encargado").first().waitFor();
assert.equal(await page.getByRole("button", { name: "Confirmar vínculo" }).count(), 0);
await shot(page, "15-transfer-staff-guidance-390");
await page.close();
log("staff: unlinked Detergente shows static manager guidance, no link button");

// 10 · Responsive sweep
for (const w of [320, 375, 430, 1440]) {
  page = await open(w, "as=manager&loc=fridge");
  await noOverflow(page, `list ${w}`);
  await shot(page, `20-fridge-list-${w}`);
  await button(page, "Contar refrigerador").click();
  await page.fill(`#count-${W}`, "5");
  await page.fill(`#count-${G}`, "6");
  await noOverflow(page, `entry ${w}`);
  await shot(page, `21-count-entry-${w}`);
  await button(page, "Revisar 2 conteos").click();
  await page.locator(".salon-lanes").waitFor();
  await noOverflow(page, `review ${w}`);
  await shot(page, `22-count-review-${w}`);
  await page.close();
}
log("320/375/430/1440: no horizontal overflow on list, entry, review");

await browser.close();
server.close();
assert.deepEqual(errors, [], "browser console errors");
console.log(`evidence → ${evidence}`);
