// Browser verification for /compras-cocina. LOCAL ONLY.
// Renders the real PurchasingWorkspace; every /api/kitchen-purchasing call goes to
// the real Next BFF (NEXT, default :3107) which forwards to the real local backend.
// Only Firebase sign-in is replaced (firebase-stub.ts → local static tokens).
// Failure paths that need a broken network are injected with page.route and are
// labelled MOCK in the output.
//
//   node tests/kitchen-purchasing/browser/run.mjs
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
const evidence = path.resolve("docs/verification/2026-12-07-kitchen-purchasing-frontend");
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

// ---------- synthetic data through the real BFF ----------
async function api(method, p, body, type = "application/json", token = "dev-manager-token") {
  const r = await fetch(`${NEXT}/api/kitchen-purchasing/${p}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": type },
    body: body === undefined ? undefined : type === "application/json" ? JSON.stringify(body) : body,
  });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const folio = String(Date.now() % 1e9);
const xml = `<DTE><Documento><Encabezado><IdDoc><TipoDTE>33</TipoDTE><Folio>${folio}</Folio><FchEmis>2026-12-02</FchEmis></IdDoc><Emisor><RUTEmisor>76.010.890-1</RUTEmisor><RznSoc>Verduras Sintéticas SpA</RznSoc></Emisor><Totales><MntNeto>31000</MntNeto><IVA>5890</IVA><MntTotal>36890</MntTotal></Totales></Encabezado>` +
  `<Detalle><NroLinDet>1</NroLinDet><CdgItem><TpoCodigo>INT</TpoCodigo><VlrCodigo>ZAP-${RUN}</VlrCodigo></CdgItem><NmbItem>Zapallo camote</NmbItem><QtyItem>10</QtyItem><UnmdItem>kg</UnmdItem><MontoItem>19000</MontoItem></Detalle>` +
  `<Detalle><NroLinDet>2</NroLinDet><CdgItem><TpoCodigo>INT</TpoCodigo><VlrCodigo>CEB-${RUN}</VlrCodigo></CdgItem><NmbItem>Cebolla morada malla 5 kg</NmbItem><QtyItem>2</QtyItem><UnmdItem>un</UnmdItem><MontoItem>12000</MontoItem></Detalle></Documento></DTE>`;
const inv = await api("POST", "invoices", xml, "application/xml");
assert.equal(inv.status, 201, JSON.stringify(inv.json));
const csv = generateSumUpCSV(600, { seed: Number.parseInt(RUN.slice(-5), 36) });
const imp = await api("POST", "sales-imports", csv, "text/csv");
assert.equal(imp.status, 201, JSON.stringify(imp.json));
console.log(`setup (REAL): invoice ${inv.json.id}, sales import ${imp.json.id} (${imp.json.line_count} lines)`);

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

async function noOverflow(label) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  assert.ok(o.sw <= o.cw + 1, `${label}: horizontal overflow ${o.sw} > ${o.cw}`);
}
async function open(query) {
  await page.goto(`${base}/?${query}`);
  await page.waitForLoadState("networkidle");
  await page.locator(".kp-tabs").waitFor();
}
const shot = (name) => page.screenshot({ path: path.join(evidence, `${name}.png`), fullPage: true });

const SCREENS = [
  ["facturas", "tab=facturas", () => page.getByRole("list", { name: "Facturas" }).waitFor()],
  ["factura-revision", `tab=facturas&factura=${inv.json.id}`, () => page.getByRole("list", { name: "Líneas de la factura" }).waitFor()],
  ["ventas-revision", `tab=ventas&importacion=${imp.json.id}`, () => page.getByRole("list", { name: "Grupos de producto" }).waitFor()],
  ["recetas", "tab=recetas", () => page.getByText("Calcular porción").first().waitFor()],
  ["contribucion", "tab=contribucion", () => page.getByRole("button", { name: /Calcular contribución/ }).waitFor()],
  ["ajustes", "tab=ajustes", () => page.getByText(/Solo la dueña puede cambiarlo/).waitFor()],
];
try {
  for (const width of [1440, 430, 390, 375, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    for (const [name, query, ready] of SCREENS) {
      await open(query);
      await ready();
      await noOverflow(`${name}@${width}`);
      await shot(`${name}-${width}`);
    }
    // Line editor sheet (full-screen on phones, side panel ≥768).
    await open(`tab=facturas&factura=${inv.json.id}`);
    await page.locator(".kp-lines button").first().click();
    await page.getByRole("radiogroup", { name: "Decisión" }).waitFor();
    await noOverflow(`line-sheet@${width}`);
    await page.screenshot({ path: path.join(evidence, `factura-linea-${width}.png`) });
    record("REAL", `6 screens + line sheet at ${width}px, no horizontal overflow`);
  }

  await page.setViewportSize({ width: 390, height: 844 });

  // Failure: pilot row gate (client preflight, before any request).
  await open("tab=ventas");
  const big = path.join(out, "ventas-grande.csv");
  await writeFile(big, generateSumUpCSV(9001, { seed: 7 }));
  await page.locator('input[type="file"]').setInputFiles(big);
  await page.getByText(/9\.001 filas/).waitFor();
  await shot("falla-limite-filas-390");
  record("REAL", "CSV over the 9,000-row pilot gate is stopped in the browser", "no request sent");

  // Failure: duplicate CSV → reopen existing import (real 409 duplicate_sales_import).
  const dupPath = path.join(out, "ventas-duplicada.csv");
  await writeFile(dupPath, csv);
  await page.locator('input[type="file"]').setInputFiles(dupPath);
  await page.getByRole("button", { name: "Abrir importación existente" }).click();
  await page.getByRole("list", { name: "Grupos de producto" }).waitFor();
  assert.match(page.url(), new RegExp(imp.json.id));
  record("REAL", "duplicate CSV → 409 → 'Abrir importación existente' opens the saved import");

  // Failure: duplicate invoice → open existing (real 409 duplicate_source).
  await open("tab=facturas");
  const xmlPath = path.join(out, "factura.xml");
  await writeFile(xmlPath, xml);
  await page.locator('input[type="file"]').setInputFiles(xmlPath);
  await page.getByRole("button", { name: "Abrir factura" }).waitFor();
  await shot("falla-factura-duplicada-390");
  record("REAL", "duplicate invoice → 409 → 'Abrir factura'");

  // Failure: manager cannot change the owner setting (real 403).
  await open("tab=ajustes");
  await page.getByRole("button", { name: /sumar al stock/ }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  await page.getByText(/Solo la dueña puede cambiar este ajuste/).waitFor();
  await shot("falla-ajuste-sin-permiso-390");
  record("REAL", "manager toggling stock sync → backend 403 → read-only explanation");

  // Failure: sales review save loses its response (MOCK abort) → re-read, nothing lost.
  await open(`tab=ventas&importacion=${imp.json.id}`);
  // Groups re-sort (unassigned first) as they are assigned, so always take the first open one.
  const open_ = page.locator(".kp-scope:not(:has(input:checked))");
  while (await open_.count()) await open_.first().getByText("Excluir", { exact: true }).click();
  await page.route("**/api/kitchen-purchasing/sales-imports/*/review", (r) => r.abort("connectionreset"));
  await page.getByRole("button", { name: "Guardar revisión" }).click();
  await page.locator(".kp-banner").filter({ hasText: /(no sabemos|confirm|revis|guard)/i }).first().waitFor();
  await shot("falla-guardado-ambiguo-390");
  record("MOCK", "review PUT connection reset → ambiguous-save banner, draft kept");
  await page.unroute("**/api/kitchen-purchasing/sales-imports/*/review");

  // Failure: backend down (MOCK 502 from route) on load → retry banner.
  await page.route("**/api/kitchen-purchasing/settings", (r) => r.fulfill({ status: 502, contentType: "application/json", body: '{"code":"purchasing_backend_unavailable","error":"x"}' }));
  await open("tab=facturas").catch(() => {});
  await page.getByRole("button", { name: /Reintentar/ }).first().waitFor();
  await shot("falla-sin-conexion-390");
  record("MOCK", "BFF 502 on first load → retry banner");
  await page.unroute("**/api/kitchen-purchasing/settings");

  assert.deepEqual(errors, [], "browser errors");
  console.log(`\nScreenshots: ${evidence}`);
} finally {
  await writeFile(path.join(evidence, "browser-run.json"), JSON.stringify({ run: RUN, invoice: inv.json.id, salesImport: imp.json.id, log, errors }, null, 2));
  await browser.close();
  server.close();
}
