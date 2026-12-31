// Shared by the salon browser verifications: serves the fixture, launches the browser
// and exports the page helpers. LOCAL ONLY; evidence goes to EVIDENCE or the given folder.
import { mkdir } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { serveFixture } from "../../browser-harness.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("/Users/javiersoto/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core");

export async function startSalon(defaultEvidence) {
  const NEXT = process.env.NEXT ?? "http://127.0.0.1:3108";
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(NEXT)) throw new Error("local only");
  const evidence = path.resolve(process.env.EVIDENCE ?? defaultEvidence);
  await mkdir(evidence, { recursive: true });

  const { server, base, stylesheets } = await serveFixture({
    next: NEXT,
    fixture: "tests/salon-stock/browser/fixture.tsx",
    stub: "tests/salon-stock/browser/firebase-stub.ts",
    pages: ["/stock-salon"],
  });
  assert.ok(stylesheets, "page stylesheets");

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
  const api = (p, body, token = "dev-manager-token") =>
    fetch(`${NEXT}/api/salon-stock/${p}`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return { NEXT, evidence, server, browser, errors, ops, qty, log, open, shot, noOverflow, button, notice, saw, api };
}
