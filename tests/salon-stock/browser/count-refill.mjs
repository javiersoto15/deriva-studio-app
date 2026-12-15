// Browser verification for /stock-salon «Contar y reponer». LOCAL ONLY.
// Renders the real SalonWorkspace; every /api/salon-stock call goes through the real
// Next BFF (NEXT, default :3108) to the real local backend on a disposable fixture DB.
// Only Firebase sign-in is replaced (firebase-stub.ts → local static dev tokens).
// The one lost-response case uses page.route to drop a delivered response: labelled MOCK.
//
//   NEXT=http://127.0.0.1:3108 node tests/salon-stock/browser/count-refill.mjs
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
const evidence = path.resolve(process.env.EVIDENCE ?? "docs/verification/2026-12-15-salon-count-refill");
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
async function create(body) {
  const r = await api("items", { request_id: crypto.randomUUID(), category: "bebidas", category_label: "Bebidas", unit: "unidades", package_note: "", ...body });
  const text = await r.text();
  assert.ok(r.status === 200 || r.status === 201, `seed ${body.name}: ${r.status} ${text}`);
  return JSON.parse(text).item;
}

/* ── Synthetic fixture: 30 linked + 7 unlinked fridge products (37), one Limpieza item ── */
const T = Date.now().toString(36).slice(-4).toUpperCase();
const L = (i) => `Linked ${String(i).padStart(2, "0")} ${T}`;
const U = (i) => `Unlinked ${String(i).padStart(2, "0")} ${T}`;
for (let i = 1; i <= 30; i++) {
  const s = await create({ name: L(i), location: "storage", quantity: "20" });
  await create({ name: L(i), location: "fridge", quantity: "6", product_id: s.product_id });
}
for (let i = 1; i <= 7; i++) await create({ name: U(i), location: "fridge", quantity: "4" });
const clean = await create({ name: `Cloro ${T}`, location: "cleaning", category: "limpieza", category_label: "Limpieza", quantity: "3" });
const snap0 = await ops();
const fridge0 = snap0.items.filter((i) => i.location === "fridge" && i.name.endsWith(T));
assert.equal(fridge0.length, 37);
const linkedIds = new Set(snap0.links.map((l) => l.destination_item_id));
assert.equal(fridge0.filter((i) => linkedIds.has(i.id)).length, 30, "30 linked by exact product match");
log(`seeded 37 synthetic fridge products (30 auto-linked, 7 unlinked) + 1 Limpieza item`);
const id = (loc, name) => snap0.items.find((i) => i.location === loc && i.name === name).id;

const row = (page, name) => page.locator(".salon-refill-row").filter({ has: page.locator("strong", { hasText: new RegExp(`^${name}$`) }) });
async function fill(page, name, before, qty) {
  const inputs = row(page, name).locator("input");
  await inputs.nth(0).fill(before);
  if (qty !== undefined) await inputs.nth(1).fill(qty);
}
function capture(page) {
  const seen = { preview: [], commit: [] };
  page.on("request", (r) => {
    if (r.method() !== "POST") return;
    if (r.url().endsWith("/api/salon-stock/refills/preview")) seen.preview.push(JSON.parse(r.postData()));
    else if (r.url().endsWith("/api/salon-stock/refills")) seen.commit.push(JSON.parse(r.postData()));
    else if (/\/api\/salon-stock\/counts/.test(r.url())) seen.legacy = true;
  });
  return seen;
}
const COUNT_KEYS = "before_quantity,count_only,destination_item_id,expected_destination_revision";
const XFER_KEYS = "before_quantity,destination_item_id,expected_destination_revision,expected_source_revision,quantity,source_item_id";
const keys = (r) => Object.keys(r).sort().join(",");
// Review must open at the top of the sheet: heading and first lane on screen.
async function reviewAtTop(page, label) {
  await page.locator(".salon-lanes--refill .salon-lane").first().waitFor();
  await page.waitForTimeout(150);
  const m = await page.evaluate(() => {
    const sheet = document.querySelector(".salon-dialog");
    const h2 = sheet.querySelector("h2").getBoundingClientRect();
    const lane = sheet.querySelector(".salon-lanes--refill .salon-lane").getBoundingClientRect();
    return { scrollTop: sheet.scrollTop, h2Top: h2.top, laneTop: lane.top, vh: innerHeight };
  });
  assert.equal(m.scrollTop, 0, `${label}: sheet scrolled ${m.scrollTop}px`);
  assert.ok(m.h2Top >= 0 && m.laneTop < m.vh, `${label}: heading/first row off screen ${JSON.stringify(m)}`);
}

// 1 · One action replaces the two fridge actions, for manager and staff
let page = await open(390, "as=manager&loc=fridge");
await button(page, "Contar y reponer").waitFor();
assert.equal(await page.getByRole("button", { name: "Contar refrigerador", exact: true }).count(), 0);
assert.equal(await page.getByRole("button", { name: "Reponer desde Bodega", exact: true }).count(), 0);
await shot(page, "01-fridge-action-manager-390");
const staff = await open(390, "as=staff&loc=fridge");
await button(staff, "Contar y reponer").waitFor();
assert.equal(await staff.getByRole("button", { name: /^Vínculos pendientes/ }).count(), 0);
await staff.close();
log("fridge shows one «Contar y reponer» (manager + staff); old «Contar refrigerador» / «Reponer desde Bodega» gone");

// 2 · Partial mixed entry: explicit 0, count + refill, 0 refill, unlinked count, missing count blocked
const seen = capture(page);
await button(page, "Contar y reponer").click();
await page.locator(".salon-refill-row").first().waitFor();
const rows37 = await page.locator(".salon-refill-row").filter({ hasText: T }).count();
assert.equal(rows37, 37, "all fridge items visible including unlinked");
assert.equal(await row(page, U(1)).locator("input").count(), 1, "unlinked: count field only");
await row(page, U(1)).getByText("No se repone").waitFor();
await shot(page, "02-entry-blank-390");
await page.locator("#salon-refill-search").fill(`Unlinked 0`);
assert.equal(await page.locator(".salon-refill-row").filter({ hasText: T }).count(), 7, "search narrows to unlinked");
await page.locator("#salon-refill-search").fill("");
await fill(page, L(1), "0");
await fill(page, L(2), "2", "5");
await fill(page, L(3), "1", "0");
await fill(page, U(1), "3");
await fill(page, L(4), "", "3");
await row(page, L(4)).getByText("Anota cuántas quedan (0 si no queda ninguna) para poder reponer.").waitFor();
assert.ok(await page.locator(".salon-submit").isDisabled(), "refill without count blocks review");
await shot(page, "03-entry-missing-count-390");
await fill(page, L(4), "4", "3");
await page.getByText(/^5 de \d+ contados$/).waitFor();
await page.getByText("2 con reposición").waitFor();
await shot(page, "04-entry-partial-390");
await fill(page, U(7), "2"); // last row: submit from the bottom of the list
await button(page, "Revisar 6 productos").click();
await reviewAtTop(page, "390 mixed review from bottom");
await shot(page, "05-review-mixed-390");
assert.equal(await page.locator(".salon-lanes--refill .salon-lane").count(), 6, "review shows completed rows only");
await button(page, "Confirmar 6 productos").click();
await saw(page, "Conteo guardado");
const note2 = await notice(page);
assert.equal(seen.preview.length, 1, "one preview");
assert.equal(seen.commit.length, 1, "one commit");
assert.ok(!seen.legacy, "no legacy /counts call");
assert.deepEqual(seen.commit[0].rows, seen.preview[0].rows, "commit sends exactly the previewed rows");
const sent = seen.commit[0].rows;
assert.deepEqual(sent.map((r) => r.destination_item_id), [L(1), L(2), L(3), L(4), U(1), U(7)].map((n) => id("fridge", n)), "display order");
assert.deepEqual(sent.map(keys), [COUNT_KEYS, XFER_KEYS, COUNT_KEYS, XFER_KEYS, COUNT_KEYS, COUNT_KEYS]);
assert.equal(sent[0].before_quantity, "0");
assert.equal(sent[1].quantity, "5");
const s2 = await ops();
const q = (loc, name) => s2.items.find((i) => i.location === loc && i.name === name).quantity;
assert.deepEqual(
  [q("fridge", L(1)), q("fridge", L(2)), q("storage", L(2)), q("fridge", L(3)), q("storage", L(3)), q("fridge", L(4)), q("storage", L(4)), q("fridge", U(1))],
  ["0", "7", "15", "1", "20", "7", "17", "3"],
);
assert.equal(q("fridge", L(5)), "6", "blank row untouched");
log(`mixed partial (manager, submitted from the bottom; review opens at top): 1 preview + 1 commit, rows [count0, xfer, count(0 refill), xfer, unlinked, unlinked]; balances fridge 0/7/1/7/3, Bodega 15/20/17 · "${note2}"`);

// 2b · Staff refills a single product
page = await open(390, "as=staff&loc=fridge");
const seen2b = capture(page);
await button(page, "Contar y reponer").click();
await page.locator(".salon-refill-row").first().waitFor();
await fill(page, L(12), "1", "2");
await button(page, "Revisar 1 producto").click();
await reviewAtTop(page, "390 staff single");
await shot(page, "05b-review-staff-single-390");
await button(page, "Confirmar 1 producto").click();
await saw(page, "Conteo guardado");
assert.equal(seen2b.commit.length, 1);
assert.deepEqual(seen2b.commit[0].rows.map(keys), [XFER_KEYS]);
const s2b = await ops();
assert.equal(s2b.items.find((i) => i.name === L(12) && i.location === "storage").quantity, "18");
assert.equal(s2b.items.find((i) => i.name === L(12) && i.location === "fridge").quantity, "3");
log(`staff single-product refill: 1 transfer row, Bodega 20→18, fridge 1+2=3 · "${await notice(page)}"`);

// 3 · Pure counts (staff) still go through /refills/preview then /refills
page = await open(390, "as=staff&loc=fridge");
const seen3 = capture(page);
await button(page, "Contar y reponer").click();
await page.locator(".salon-refill-row").first().waitFor();
await fill(page, L(5), "0");
await fill(page, U(2), "5");
await fill(page, L(6), "2", "0");
await button(page, "Revisar 3 productos").click();
await reviewAtTop(page, "390 counts only");
await shot(page, "06-review-counts-only-390");
await button(page, "Guardar conteo de 3 productos").click();
await saw(page, "sin reposición");
assert.equal(seen3.preview.length, 1);
assert.equal(seen3.commit.length, 1);
assert.ok(seen3.commit[0].rows.every((r) => keys(r) === COUNT_KEYS));
const s3 = await ops();
assert.equal(s3.items.find((i) => i.name === L(6) && i.location === "storage").quantity, "20");
log(`pure counts (staff): 1 preview + 1 /refills, 3 count_only rows, Bodega untouched · "${await notice(page)}"`);

// 4 · Lost response → identical retry → replayed once (MOCK: response dropped after delivery)
await button(page, "Contar y reponer").click();
await page.locator(".salon-refill-row").first().waitFor();
await fill(page, L(7), "1", "2");
await fill(page, U(3), "0");
await button(page, "Revisar 2 productos").click();
await page.locator(".salon-lanes--refill").waitFor();
let dropped = null;
await page.route("**/api/salon-stock/refills", async (route) => {
  dropped = route.request().postData();
  await route.fetch();
  await route.abort("failed");
});
await button(page, "Confirmar 2 productos").click();
await page.getByText("Operación sin confirmar").waitFor();
await shot(page, "07-uncertain-retry-390");
await page.unroute("**/api/salon-stock/refills");
let retried = null;
page.on("request", (r) => r.url().endsWith("/api/salon-stock/refills") && (retried = r.postData()));
await button(page, "Reintentar la misma operación").click();
await saw(page, "Ya estaba guardado");
assert.equal(retried, dropped, "retry resends the identical payload");
const s4 = await ops();
assert.equal(s4.items.find((i) => i.name === L(7) && i.location === "storage").quantity, "18", "Bodega moved once");
assert.equal(s4.items.find((i) => i.name === L(7) && i.location === "fridge").quantity, "3");
log("MOCK lost response (staff): identical mixed payload replayed; Bodega moved once 20→18, fridge 1+2=3");

// 5 · Full 37-row submission, 10 refills, in one confirmation
page = await open(1440, "as=manager&loc=fridge");
const seen5 = capture(page);
await button(page, "Contar y reponer").click();
await page.locator(".salon-refill-row").first().waitFor();
for (let i = 1; i <= 30; i++) await fill(page, L(i), "1", i <= 10 ? "1" : "");
for (let i = 1; i <= 7; i++) await fill(page, U(i), "2");
await page.getByText(/^37 de \d+ contados$/).waitFor();
await shot(page, "08-entry-37-1440");
await button(page, "Revisar 37 productos").click();
await reviewAtTop(page, "1440 37 rows from bottom");
await shot(page, "09-review-37-1440");
await button(page, "Confirmar 37 productos").click();
await saw(page, "Conteo guardado");
const rows5 = seen5.commit[0].rows;
assert.equal(rows5.length, 37);
assert.equal(rows5.filter((r) => !r.count_only).length, 10);
log(`37-row commit: 37 rows (10 transfers + 27 counts) in one /refills · "${await notice(page)}"`);

// 6 · Limpieza untouched by all of the above
const s6 = await ops();
const c6 = s6.items.find((i) => i.id === clean.id);
assert.equal(c6.quantity, "3");
assert.equal(c6.revision, clean.revision);
log("Limpieza item unchanged (quantity 3, same revision)");

// 7 · Responsive sweep: entry with drafts + review
for (const w of [320, 375, 390, 430, 1440]) {
  const p = await open(w, "as=manager&loc=fridge");
  await noOverflow(p, `${w} list`);
  await button(p, "Contar y reponer").click();
  await p.locator(".salon-refill-row").first().waitFor();
  await fill(p, L(11), "0", "3");
  await fill(p, U(7), "1"); // bottom row

  await noOverflow(p, `${w} entry`);
  await shot(p, `20-entry-${w}`);
  await button(p, "Revisar 2 productos").click();
  await reviewAtTop(p, `${w} review`);
  await noOverflow(p, `${w} review`);
  await shot(p, `21-review-${w}`);
  await p.close();
}
log("no horizontal overflow at 320/375/390/430/1440 (list, entry, review); review opens at top after submitting from the bottom row");

assert.deepEqual(errors, []);
await browser.close();
server.close();
console.log("ALL CHECKS PASSED");
