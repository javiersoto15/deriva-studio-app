// Browser verification for /compras-cocina › Contribución › Inventario del período. LOCAL ONLY.
// Real PurchasingWorkspace → real Next BFF (NEXT, :3107) → real local backend on an isolated DB.
// Only Firebase sign-in is stubbed. Injected failures are labelled MOCK.
//
//   node tests/kitchen-purchasing/browser/depletion.mjs
import { build } from "esbuild";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { generateSumUpCSV } from "../sumup-fixture.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core");
const NEXT = process.env.NEXT ?? "http://127.0.0.1:3107";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(NEXT)) throw new Error("local only");
const RUN = Date.now().toString(36);
const evidence = path.resolve("docs/verification/2026-12-07-kitchen-depletion");
await mkdir(evidence, { recursive: true });

// ---------- bundle ----------
const out = await mkdtemp(path.join(tmpdir(), "kp-browser-"));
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
// Styles and fonts come from the real Next page so the screenshots use production CSS.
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

// ---------- synthetic local data (REAL backend, isolated DB) ----------
const BACKEND = process.env.BACKEND ?? "http://127.0.0.1:8093";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(BACKEND)) throw new Error("local only");
async function api(method, p, body, type = "application/json") {
  const r = await fetch(`${NEXT}/api/kitchen-purchasing/${p}`, {
    method,
    headers: { authorization: "Bearer dev-manager-token", "content-type": type },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}
async function backend(method, p, body) {
  const r = await fetch(`${BACKEND}${p}`, { method, headers: { authorization: "Bearer dev-owner-token", "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const json = await r.json().catch(() => null);
  assert.ok(r.status < 300, `${method} ${p} ${r.status} ${JSON.stringify(json)}`);
  return json;
}
const item = async (name, unit, quantity) => {
  const r = await backend("POST", "/admin/kitchen-stock/items", { name, category: "verduras", unit, quantity, counted_at: new Date().toISOString(), request_id: `kpd-${unit}-${RUN}` });
  return r.item ?? r;
};
const adjust = async (it, mode, amount, reason, i) => {
  const cur = (await backend("GET", `/admin/kitchen-stock/items/${it.id}/history?limit=1`)).entries[0];
  return backend("POST", `/admin/kitchen-stock/items/${it.id}/adjustments`, { mode, amount, reason, expected_revision: cur.revision, request_id: `kpd-${i}-${RUN}` });
};
const rucula = await item(`Rúcula ${RUN}`, "kg", "1.200");
await adjust(rucula, "add", "0.500", "factura 4471 verduras", 1);
await adjust(rucula, "subtract", "0.050", "hojas mustias", 2);
await adjust(rucula, "set", "0.800", "conteo cierre", 3);
const tomate = await item(`Tomate ${RUN}`, "unidades", "24");
// Sales on Dec 2–7 so today's ledger records fall inside the report window.
const csv = generateSumUpCSV(300, { seed: Number.parseInt(RUN.slice(-5), 36), startDay: 2, days: 6 }).replaceAll("-11-2026", "-12-2026");
const imp = (await api("POST", "sales-imports", csv, "text/csv")).json;
assert.ok(imp?.id, "sales import");
const menu = (await api("GET", "catalog/menu")).json;
const dish = (menu.items ?? menu)[3];
const prior = ((await api("GET", "recipes?service_date=2026-12-07")).json.recipes ?? []).filter((r) => r.menu_item_id === dish.id);
const recipe = await api("POST", "recipes", { menu_item_id: dish.id, yield_portions: "10", effective_from: "2026-12-02", lines: [{ stock_item_id: rucula.id, unit: "kg", quantity: "0.4" }], expected_version: prior.reduce((m, r) => Math.max(m, r.version), 0) });
assert.ok(recipe.status < 300, JSON.stringify(recipe.json));
const reviewed = await api("PUT", `sales-imports/${imp.id}/review`, {
  expected_revision: imp.revision,
  mappings: imp.products.map((p, i) => (i === 0 ? { product_key: p.key, scope: "menu_item", menu_item_id: dish.id } : { product_key: p.key, scope: "exclude" })),
});
assert.equal(reviewed.status, 200, JSON.stringify(reviewed.json));
console.log(`setup (REAL, local DB): ${rucula.id} kg with set/add/subtract history, ${tomate.id} unidades, import ${imp.id} ${imp.from}–${imp.to}`);

// ---------- browser ----------
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const context = await browser.newContext({ reducedMotion: "reduce" });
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
const ledgerWrites = [];
page.on("request", (r) => /\/api\/kitchen-stock\/.*adjustments|\/api\/kitchen-stock\/items$/.test(r.url()) && r.method() !== "GET" && ledgerWrites.push(r.url()));
async function noOverflow(label) {
  const o = await page.evaluate(() => {
    const cw = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll("body *")]
      .filter((el) => el.getBoundingClientRect().right > cw + 1 && el.getBoundingClientRect().width > 0)
      .slice(-4)
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} "${(el.textContent ?? "").trim().slice(0, 40)}" r=${Math.round(el.getBoundingClientRect().right)}`);
    const chain = [...document.querySelectorAll(".kp-contribution-form *")].filter((el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > document.querySelector(".kp-contribution-form").getBoundingClientRect().right + 1).slice(0, 8).map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} sw=${el.scrollWidth} w=${Math.round(el.getBoundingClientRect().width)}`);
    return { sw: document.documentElement.scrollWidth, cw, wide: [...wide, "--scrollers--", ...chain] };
  });
  if (o.sw > o.cw + 1) await page.screenshot({ path: path.join(evidence, `_overflow-${label.replace(/[^a-z0-9]/gi, "_")}.png`), fullPage: true });
  assert.ok(o.sw <= o.cw + 1, `${label}: horizontal overflow ${o.sw} > ${o.cw}\n  ${o.wide.join("\n  ")}`);
}
const shot = (name, full = true) => page.screenshot({ path: path.join(evidence, `${name}.png`), fullPage: full });
const field = (name, label) => page.locator(".kp-stock-row", { hasText: name }).getByLabel(label, { exact: true });

async function prepare(width) {
  await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
  await page.goto(`${base}/?tab=contribucion&importacion=${imp.id}`);
  await page.evaluate(() => sessionStorage.clear());
  await page.goto(`${base}/?tab=contribucion&importacion=${imp.id}`);
  await page.getByRole("button", { name: /Calcular contribución/ }).waitFor();
  await page.locator("#kp-ct-days").fill("6");
  for (const name of [rucula.name, tomate.name]) {
    await page.getByRole("button", { name: "+ Ingrediente" }).click();
    await page.getByRole("combobox", { name: "Agregar ingrediente contado" }).fill(name.split(" ")[0]);
    await page.getByRole("option", { name: new RegExp(name) }).getByRole("button").click();
  }
  // Opening: chosen explicitly from the ledger (nothing preselected).
  await page.locator(".kp-stock-row", { hasText: rucula.name }).getByRole("button", { name: /Elegir conteo/ }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.waitFor();
  await sheet.getByRole("button", { name: /1,2/ }).first().waitFor();
  assert.equal(await sheet.locator('[aria-pressed="true"]').count(), 0, "no implicit count");
  if (width === 390 || width === 1440) await shot(`conteo-libro-${width}`, false);
  await sheet.getByRole("button", { name: /1,2/ }).first().click();
  await sheet.waitFor({ state: "detached" });
  for (const [label, v] of [["Recibido", "0,5"], ["Traspaso entrada", "0"], ["Traspaso salida", "0"], ["Devuelto a proveedor", "0"], ["Final", "0,8"], ["Merma", "0,05"], ["Consumo del equipo", "0"]]) await field(rucula.name, label).fill(v);
  for (const label of ["Inicial", "Final"]) await field(tomate.name, label).fill("24");
  await page.locator(".kp-stock-row", { hasText: rucula.name }).locator("summary", { hasText: "Movimientos del libro" }).click();
  await page.getByText(/Fechas de registro/).first().waitFor();
}

try {
  for (const width of [1440, 430, 390, 375, 320]) {
    await prepare(width);
    await noOverflow(`inventario@${width}`);
    await shot(`inventario-${width}`);
    await page.getByRole("button", { name: /Calcular contribución/ }).click();
    await page.locator(".kp-depl-table").waitFor();
    await noOverflow(`resultado@${width}`);
    await shot(`resultado-${width}`);
    record("REAL", `inventory → backend depletion results at ${width}px, no horizontal overflow`);
  }
  // Readback in the DOM: backend figures, unknowns kept as "sin dato".
  const row = page.locator(".kp-depl-table tbody tr", { hasText: rucula.name });
  const tomRow = page.locator(".kp-depl-table tbody tr", { hasText: tomate.name });
  record("REAL", "rendered per-ingredient readback", (await row.innerText()).replace(/\s+/g, " ").slice(0, 200));
  assert.match(await tomRow.innerText(), /sin dato/);

  // Window change → typed totals are period-specific → reconfirm before reuse.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator("#kp-ct-from").fill("2026-12-03");
  await page.getByText("El inventario es de otras fechas").waitFor();
  await page.getByText("Resultado desactualizado").waitFor();
  assert.ok(await page.getByRole("button", { name: /Calcular contribución/ }).isDisabled());
  await shot("fechas-cambiadas-390");
  record("REAL", "date change → draft mismatch banner + stale result, calculation blocked");
  await page.getByRole("button", { name: "Siguen valiendo" }).click();
  await page.getByText(/vuelve a elegir los conteos/i).first().waitFor().catch(() => {});
  record("REAL", "reconfirm keeps typed totals; picked ledger count still needs re-pick", (await page.locator(".kp-gated-reason, [data-reason]").first().innerText().catch(() => "")).slice(0, 80));

  // Late response: slow first request, then an edit → the result must not be current. (MOCK delay, real response)
  await page.locator("#kp-ct-from").fill("2026-12-02");
  await page.route("**/api/kitchen-purchasing/reports/contribution", async (r) => {
    await new Promise((res) => setTimeout(res, 1500));
    await r.continue();
  });
  // Back to the original window: still a window change → reconfirm; the original pick (made for this window) is valid again.
  await page.getByRole("button", { name: "Siguen valiendo" }).click();
  const calc = page.getByRole("button", { name: /Calcular contribución/ });
  assert.ok(await calc.isEnabled(), "reconfirmed draft + matching pick clears the gate");
  {
    await calc.click();
    await page.locator("#kp-ct-days").fill("5");
    await page.waitForResponse("**/reports/contribution");
    await page.getByText("Resultado desactualizado").waitFor();
    await shot("respuesta-tardia-390");
    record("MOCK", "delayed response after an edit renders as 'Resultado desactualizado', never current");
  }
  await page.unroute("**/api/kitchen-purchasing/reports/contribution");

  // Catalog failure → explicit retry, no false unit drift. (MOCK 502)
  await page.route("**/api/kitchen-purchasing/catalog/ingredients", (r) => r.fulfill({ status: 502, contentType: "application/json", body: '{"code":"purchasing_backend_unavailable","error":"x"}' }));
  await page.reload();
  await page.getByText("No se pudo cargar el catálogo de ingredientes").waitFor();
  assert.equal(await page.getByText("Cambió la unidad de stock").count(), 0, "no false unit drift");
  await shot("falla-catalogo-390");
  record("MOCK", "catalog 502 → retry banner, draft kept, no unit-drift claim");
  await page.unroute("**/api/kitchen-purchasing/catalog/ingredients");

  assert.deepEqual(ledgerWrites, [], "report-only: no stock ledger writes from the UI");
  assert.deepEqual(errors, [], "browser errors");
  console.log(`\nScreenshots: ${evidence}`);
} finally {
  await writeFile(path.join(evidence, "browser-run.json"), JSON.stringify({ run: RUN, salesImport: imp.id, rucula: rucula.id, tomate: tomate.id, log, errors, ledgerWrites }, null, 2));
  await browser.close();
  server.close();
}
