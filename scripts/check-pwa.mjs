// Smoke-test a production build on an ephemeral loopback port. Chrome treats
// app.localhost as a secure context, and Next selects the Companion surface.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import next from "next";

const app = next({ dev: false });
await app.prepare();
const handle = app.getRequestHandler();
const worker = await readFile("public/sw.js", "utf8");
let disconnected = false;
let version = 1;
const server = createServer((req, res) => {
  if (disconnected) return req.socket.destroy();
  if (req.url === "/sw.js") {
    res.setHeader("Content-Type", "application/javascript");
    return res.end(worker + "\n// test release " + version);
  }
  return handle(req, res);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://app.localhost:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ locale: "es-CL" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/inicio", { waitUntil: "domcontentloaded" });
  const manifest = await page.evaluate(async () => (await fetch("/manifest.webmanifest")).json());
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/inicio");
  for (const size of [192, 512]) {
    assert(manifest.icons.some(icon => icon.sizes === size + "x" + size));
  }
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  version++;
  // An installed app which returns to the foreground must check for updates
  // without reloading a member's active form or redemption.
  await page.evaluate(() => {
    navigator.serviceWorker.addEventListener("controllerchange", () => { window.updated = true; }, { once: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForFunction(() => window.updated === true, null, { timeout: 15000 });
  assert.equal(page.url(), origin + "/inicio");
  const cached = await page.evaluate(async () => {
    const entries = await Promise.all((await caches.keys()).map(async key => (await caches.open(key)).keys()));
    return entries.flat().map(request => new URL(request.url).pathname);
  });
  assert(cached.includes("/brand/companion-offline.html"));
  assert(!cached.some(path => /^\/(api\/)?(me|staff|admin)\//.test(path)));
  disconnected = true;
  const url = origin + "/actividad?ver=boletas";
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  assert(response.fromServiceWorker());
  await page.getByRole("button", { name: "Volver a intentar" }).waitFor({ timeout: 5000 });
  assert.equal(page.url(), url);
  disconnected = false;
  const retry = page.waitForResponse(r => r.url() === url && r.request().isNavigationRequest());
  await page.getByRole("button", { name: "Volver a intentar" }).click();
  assert.equal((await retry).status(), 200);
  assert.deepEqual(errors, []);
  console.log("Companion manifest, worker upgrade, offline fallback and online retry passed");
} finally {
  await browser?.close();
  server.close();
  server.closeAllConnections();
  await app.close();
}
