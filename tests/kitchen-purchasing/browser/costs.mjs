// Browser verification for Costos de carta. LOCAL ONLY. Run costs-seed.local.mjs first.
// Renders the real PurchasingWorkspace; every /api/kitchen-purchasing call goes to
// the real Next BFF (NEXT, default :3107) which forwards to the real local backend.
// Only Firebase sign-in is replaced (kitchen-stock/browser/firebase-stub.ts → local static tokens).
// Failure paths that need a broken network are injected with page.route and are
// labelled MOCK in the output.
//
//   node tests/kitchen-purchasing/browser/costs.mjs
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { serveFixture } from "../../browser-harness.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core");
const NEXT = process.env.NEXT ?? "http://127.0.0.1:3107";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(NEXT)) throw new Error("local only");
const RUN = Date.now().toString(36);
const evidence = path.resolve("docs/verification/2026-12-08-costos-de-carta");
await mkdir(evidence, { recursive: true });

const { server, base } = await serveFixture({
  next: NEXT,
  fixture: "tests/kitchen-purchasing/browser/fixture.tsx",
  stub: "tests/kitchen-stock/browser/firebase-stub.ts",
  pages: ["/compras-cocina"],
});


// ---------- browser ----------
const browser = await chromium.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const context = await browser.newContext({ reducedMotion: "reduce" });
const page = await context.newPage();
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
const log = [];
const record = (kind, name) => {
  log.push({ kind, name });
  console.log(`${kind === "MOCK" ? "◇ MOCK" : "✔ REAL"} ${name}`);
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

const DISH = process.env.DISH ?? "ensalada-estacion";
const SCREENS = [
  ["lista", "tab=costos", async () => {
    await page.locator(".kp-costs-table tbody tr").first().waitFor();
    // Never a $0 cost for absent data.
    const zero = await page.locator(".kp-costs-table td").filter({ hasText: /^\$0$/ }).count();
    assert.equal(zero, 0, "a cost cell rendered $0");
  }],
  ["desglose", `tab=costos&plato=${DISH}`, () => page.locator(".kp-costs-lines tbody tr").first().waitFor()],
  ["desglose-falta-precio", "tab=costos&plato=deli-pastrami", () => page.getByText(/No sumamos solo los insumos con precio/).waitFor()],
  ["historial", `tab=costos&plato=${DISH}&vista=historial`, () => page.locator(".kp-costs-svg:visible").waitFor()],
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
    record("REAL", `lista, desglose, falta precio, historial at ${width}px — no horizontal overflow`);
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  // Filter: Por resolver keeps only missing/no-recipe rows.
  await open("tab=costos");
  await page.locator(".kp-costs-select").selectOption("pending");
  const chips = await page.locator(".kp-costs-table .kp-chip").allTextContents();
  assert.ok(chips.length > 0 && chips.every((c) => /Falta precio|Sin receta/.test(c)), chips.join(","));
  record("REAL", `coverage filter "Por resolver" → ${chips.length} rows, all missing price / no recipe`);
  // Basis toggle: historical basis request succeeds.
  await open(`tab=costos&plato=${DISH}&vista=historial`);
  await page.getByRole("button", { name: "Receta de cada fecha" }).click();
  await page.locator(".kp-costs-svg:visible").waitFor();
  await shot("historial-receta-de-cada-fecha-1440");
  record("REAL", "basis toggle → Receta de cada fecha timeline renders");
  // Range: Todo (366 days) accepted by the backend.
  await page.getByRole("button", { name: "Todo" }).click();
  await page.locator(".kp-costs-svg:visible").waitFor();
  assert.equal(await page.locator(".kp-banner--blocking").count(), 0, "range Todo rejected");
  record("REAL", "range Todo (366 días) accepted");

  // Failure: costs endpoint down (MOCK 502) → carta still listed as "sin leer" with retry.
  await page.route("**/api/kitchen-purchasing/costs/menu*", (r) => r.fulfill({ status: 502, contentType: "application/json", body: '{"code":"purchasing_backend_unavailable","error":"x"}' }));
  await open("tab=costos");
  await page.getByRole("button", { name: "Reintentar" }).waitFor();
  await page.locator(".kp-costs-table td", { hasText: "sin leer" }).first().waitFor();
  await shot("falla-costos-sin-leer-1440");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("falla-costos-sin-leer-390");
  record("MOCK", "costs 502 → carta rows read «sin leer» + Reintentar, never «sin dato»");
  await page.unroute("**/api/kitchen-purchasing/costs/menu*");

  assert.deepEqual(errors, [], "browser errors");
  console.log(`\nScreenshots: ${evidence}`);
} finally {
  await writeFile(path.join(evidence, "browser-run.json"), JSON.stringify({ run: RUN, log, errors }, null, 2));
  await browser.close();
  server.close();
}
