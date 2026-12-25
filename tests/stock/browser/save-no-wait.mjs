// Browser verification: a stock save finishes when it is confirmed, not when the list
// has reloaded. LOCAL ONLY. Renders the real kitchen and salon workspaces with the
// real clients against an in-memory API with the backend's rules: expected revisions,
// and an immutable replay for a repeated request id. Every answer can be held, lost or failed.
//
//   node tests/stock/browser/save-no-wait.mjs [name filter]
//   PLAYWRIGHT=<path to playwright-core> CHROME=<chromium binary> to use another browser.
import { build } from "esbuild";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright-core");

const out = await mkdtemp(path.join(tmpdir(), "stock-save-"));
const stub = path.resolve("tests/salon-stock/browser/firebase-stub.ts");
await build({
  entryPoints: ["tests/stock/browser/fixture.tsx"],
  bundle: true,
  outdir: out,
  jsx: "automatic",
  tsconfig: "tsconfig.test.json",
  define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
  plugins: [{ name: "firebase-stub", setup: (b) => b.onResolve({ filter: /auth\/firebase$/ }, () => ({ path: stub })) }],
  loader: { ".css": "empty" },
});
const js = await readFile(path.join(out, "fixture.js"));

// ---------- API double ----------
const T0 = "2026-12-20T12:00:00Z";
const TAKERS = ["Benja", "Mari", "Nacha", "Luis", "Cristobal", "Marvin", "Nadia", "Cony", "Macarena", "Paulina"];
let db, holds, log;
function reset() {
  const kitchen = (id, name) => ({ id, name, category: "verduras", unit: "kg", package_note: "", quantity: "10", revision: 2, counted_at: T0, updated_at: T0 });
  const salon = (id, name, location) => ({
    id, name, location, category: "bebidas", category_label: "Bebidas", category_is_inferred: false, unit: "unidades", package_note: "",
    source_markers: [], source_notes: [], source_line: "", source_row_id: "t", source_section: null,
    observation: { observed_at: null, date: null, period: null, precision: "unknown", source: null }, quantity: "10", revision: 2, updated_at: T0,
  });
  db = {
    kitchen: [kitchen("k_a", "Ajo"), kitchen("k_b", "Betarraga")],
    salon: [salon("salon_a", "Agua", "storage"), salon("salon_b", "Bitter", "storage"), salon("salon_f", "Agua", "fridge"), salon("salon_c", "Cloro", "cleaning")],
    links: [{ source_item_id: "salon_a", destination_item_id: "salon_f" }],
    replays: new Map(),
  };
  for (const h of holds ?? []) h.release();
  holds = [];
  log = [];
}
const milli = (v) => Math.round(Number(v) * 1000);
const num = (m) => String(m / 1000);
/** The change every save makes, under the backend's revision rule. */
function apply(item, field, mode, amount, expected, conflict) {
  if (item.revision !== expected) return { status: 409, body: { code: conflict, item: { ...item } } };
  item[field] = num(mode === "set" ? milli(amount) : milli(item[field]) + (mode === "subtract" ? -1 : 1) * milli(amount));
  item.revision++;
  item.updated_at = new Date().toISOString();
  if ("counted_at" in item) item.counted_at = item.updated_at;
  return { status: 200, body: { item: { ...item }, movement: null } };
}
const find = (list, id) => list.find((i) => i.id === id);
/** Someone else saves the same item from another device. */
const elsewhere = (item, field, amount) => apply(item, field, "set", amount, item.revision);
function answer(method, url, body) {
  const p = url.pathname;
  let m;
  if (method === "GET") {
    if (p === "/api/kitchen-stock") return { status: 200, body: { items: db.kitchen, now: T0 } };
    if (p === "/api/salon-stock") return { status: 200, body: { items: db.salon, now: T0, withdrawal_takers: TAKERS } };
    if (p === "/api/salon-stock/operations") return { status: 200, body: { items: db.salon, links: db.links, observations: [], can_confirm_links: true } };
    return { status: 200, body: { entries: [], has_more: false, next_before_revision: null } };
  }
  const old = db.replays.get(body.request_id);
  if (old) return old;
  let r;
  if ((m = p.match(/^\/api\/kitchen-stock\/items\/([^/]+)\/adjustments$/))) r = apply(find(db.kitchen, m[1]), "quantity", body.mode, body.amount, body.expected_revision, "revision_conflict");
  else if (p === "/api/kitchen-stock/items") {
    const item = { id: "k_new", name: body.name, category: body.category, unit: body.unit, package_note: "", quantity: body.quantity, revision: body.quantity === null ? 0 : 1, counted_at: null, updated_at: T0 };
    db.kitchen.push(item);
    r = { status: 201, body: { item: { ...item } } };
  } else if ((m = p.match(/^\/api\/salon-stock\/items\/([^/]+)\/adjustments$/))) r = apply(find(db.salon, m[1]), "quantity", body.mode, body.amount, body.expected_revision, "revision_conflict");
  else if (p === "/api/salon-stock/withdrawals") r = apply(find(db.salon, body.item_id), "quantity", "subtract", body.amount, body.expected_revision, "revision_conflict");
  else if (p === "/api/salon-stock/supply-receipts") {
    r = apply(find(db.salon, body.item_id), "quantity", "add", body.quantity, body.expected_revision, "revision_conflict");
    if (r.status === 200) r.body = { replayed: false, items: [r.body.item] };
  } else if (p === "/api/salon-stock/items") {
    const item = { ...find(db.salon, "salon_a"), id: "salon_new", name: body.name, location: body.location, quantity: body.quantity, revision: 1 };
    db.salon.push(item);
    db.links.push({ source_item_id: "salon_b", destination_item_id: item.id }); // linked by name; the answer does not say so
    r = { status: 201, body: { item: { ...item }, movement: null } };
  }
  if (r.status < 300) db.replays.set(body.request_id, JSON.parse(JSON.stringify(r)));
  return r;
}
const reads = /^GET \/api\/(kitchen-stock|salon-stock)$/;
const writes = /^POST /;
/** Holds matching answers, computed on arrival, until release(). `how`: "answer" | "lose" | 503.
 *  `cancelled` counts the requests the browser gave up on. */
function hold(match, how = "answer") {
  let release;
  const h = { match, how, arrived: 0, cancelled: 0, open: new Promise((r) => (release = r)), release: () => (h.match = /^$/, release()) };
  holds.push(h);
  return h;
}
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  res.setHeader("Connection", "close"); // no reused socket, so a lost answer is not silently resent by the browser
  if (url.pathname === "/app.js") return res.setHeader("Content-Type", "text/javascript"), res.end(js);
  if (!url.pathname.startsWith("/api/")) return res.setHeader("Content-Type", "text/html"), res.end('<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/app.js"></script>');
  let raw = "";
  for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : null, key = `${req.method} ${url.pathname}`;
  const h = holds.find((x) => x.match.test(key));
  const failed = h && typeof h.how === "number";
  const r = failed ? { status: h.how, body: { code: "down" } } : answer(req.method, url, body);
  const text = JSON.stringify(r.body);
  log.push({ key, body, status: r.status });
  if (h) {
    h.arrived++;
    res.on("close", () => { if (!res.writableFinished) h.cancelled++; });
    await h.open;
  }
  if (h?.how === "lose") return res.destroy();
  res.statusCode = r.status;
  res.setHeader("Content-Type", "application/json");
  res.end(text);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});

// ---------- one driver per workspace ----------
const until = async (check, what) => {
  for (let i = 0; i < 200; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 20)); }
  assert.fail("timed out: " + what);
};
const settle = () => new Promise((r) => setTimeout(r, 150));
const saves = () => log.filter((l) => writes.test(l.key));
const kitchen = {
  app: "kitchen", field: "quantity", A: "Ajo", B: "Betarraga", conflict: "Alguien cambió este conteo",
  item: (n) => db.kitchen.find((i) => i.name === n),
  openItem: (p, n) => p.locator(".kitchen-row", { hasText: n }).locator("button.kitchen-count").click(),
  type: (p, v) => p.fill("#adjust-amount", v),
  save: (p) => p.locator(".kitchen-save").click(),
  closed: (p) => p.locator("[role=dialog]").count().then((c) => c === 0),
  shown: (p, n) => p.locator(".kitchen-row", { hasText: n }).locator("button.kitchen-count").innerText().then((t) => t.split(" ")[0]),
  openShown: (p) => p.locator(".kitchen-current strong").innerText().then((t) => t.split(" ")[0]),
  close: (p) => p.getByRole("button", { name: "Cerrar", exact: true }).click(),
  retry: (p) => p.getByRole("button", { name: "Reintentar el mismo cambio" }),
  stale: "El cambio se guardó, pero no pudimos actualizar el inventario. Actualiza la lista antes de seguir.",
  pendingKey: "deriva:kitchen-stock:pending:local-manager",
};
const salon = {
  ...kitchen, app: "salon", A: "Agua", B: "Bitter", conflict: "El saldo cambió",
  item: (n) => db.salon.find((i) => i.name === n && i.location === "storage"),
  openItem: async (p, n) => (await p.locator(".salon-row", { hasText: n }).locator("button.salon-count-action").click(), p.getByRole("button", { name: /Corregir|Fijar/ }).first().click()),
  type: async (p, v) => (await p.fill("#salon-adjust-amount", v), p.fill("#salon-adjust-reason", "Recuento")),
  save: (p) => p.locator(".salon-submit").click(),
  openShown: (p) => p.locator(".salon-current strong").innerText().then((t) => t.split(" ")[0]),
  shown: (p, n) => p.locator(".salon-row", { hasText: n }).locator(".salon-row-quantity strong").innerText(),
  retry: (p) => p.getByRole("button", { name: "Reintentar la misma operación" }),
  stale: "La operación quedó registrada, pero no pudimos actualizar el saldo. Actualiza el inventario antes de seguir.",
  pendingKey: "deriva:salon-stock:pending:local-manager",
};
async function open(app) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${base}/?app=${app}`);
  await page.locator(".kitchen-row, .salon-row").first().waitFor();
  return page;
}
const errors = [];
const tests = [];
const test = (name, app, run) => tests.push({ name: `${app} · ${name}`, app, run });
const count = async (w, page, name, value) => (await w.openItem(page, name), await w.type(page, value), await w.save(page));

for (const w of [kitchen, salon]) {
  const value = (n) => w.item(n)[w.field];
  test("closes on the confirmed save and shows it while the list is still loading", w.app, async (page) => {
    elsewhere(w.item(w.B), w.field, "77");
    const list = hold(reads);
    await count(w, page, w.A, "3");
    await until(() => w.closed(page), "form closed before the list answered");
    assert.equal(await w.shown(page, w.A), "3");
    await until(() => list.arrived === 1, "one re-read");
    assert.equal(await page.evaluate((k) => sessionStorage.getItem(k), w.pendingKey), null);
    list.release();
    await until(async () => (await w.shown(page, w.B)) === "77", "other people's changes arrive");
    assert.equal(await w.shown(page, w.A), "3");
  });
  test("two quick saves of one item use consecutive revisions; the late list does not undo the second", w.app, async (page) => {
    const first = hold(reads);
    await count(w, page, w.A, "3");
    await until(() => w.closed(page), "first closed");
    await until(() => first.arrived === 1, "first list read");
    first.match = /^$/;
    const second = hold(reads);
    await count(w, page, w.A, "4");
    await until(() => w.closed(page), "second closed");
    assert.deepEqual(saves().map((s) => [s.body.expected_revision, s.status]), [[2, 200], [3, 200]]);
    first.release();
    await settle();
    assert.equal(await w.shown(page, w.A), "4");
    second.release();
    await settle();
    assert.equal(await w.shown(page, w.A), "4");
    assert.equal(value(w.A), "4");
  });
  test("another item can be saved during the refresh", w.app, async (page) => {
    const list = hold(reads);
    await count(w, page, w.A, "3");
    await until(() => w.closed(page), "first closed");
    await count(w, page, w.B, "5");
    await until(() => w.closed(page), "second closed");
    list.release();
    await settle();
    assert.deepEqual([await w.shown(page, w.A), await w.shown(page, w.B)], ["3", "5"]);
    assert.deepEqual(saves().map((s) => s.status), [200, 200]);
  });
  test("a refresh never changes an open form, so a colleague's count is not overwritten", w.app, async (page) => {
    elsewhere(w.item(w.B), w.field, "77");
    const list = hold(reads);
    await count(w, page, w.A, "3");
    await until(() => w.closed(page), "first closed");
    await w.openItem(page, w.B);
    await w.type(page, "5");
    list.release();
    await settle();
    await w.save(page);
    await page.getByText(w.conflict).first().waitFor();
    assert.equal(value(w.B), "77");
    assert.equal(saves().at(-1).status, 409);
    await w.save(page); // now against the count shown in the conflict
    await until(() => w.closed(page), "saved after the conflict");
    assert.equal(value(w.B), "5");
  });
  // A colleague counts B after our last read; the re-read lands around the moment B opens,
  // before anything is typed. B must open on the new count or end in the conflict.
  test("a re-read that lands before the form opens is what the form shows", w.app, async (page) => {
    elsewhere(w.item(w.B), w.field, "77");
    const list = hold(reads);
    await count(w, page, w.A, "3");
    await until(() => list.arrived === 1, "re-read");
    list.release();
    await until(async () => (await w.shown(page, w.B)) === "77", "new count listed");
    await w.openItem(page, w.B);
    assert.equal(await w.openShown(page), "77");
    await w.type(page, "5");
    await w.save(page);
    await until(() => w.closed(page), "saved");
    assert.deepEqual([saves().at(-1).body.expected_revision, saves().at(-1).status], [3, 200]);
  });
  for (const wait of [0, 5, 10, 20, 30, 40, 60, 80])
    test(`a re-read that lands as the form opens (+${wait} ms) never hides an overwrite`, w.app, async (page) => {
      elsewhere(w.item(w.B), w.field, "77");
      const list = hold(reads);
      await count(w, page, w.A, "3");
      await until(() => list.arrived === 1, "re-read");
      setTimeout(list.release, wait);
      await w.openItem(page, w.B);
      const seen = await w.openShown(page);
      await settle();
      assert.equal(await w.openShown(page), seen, "the open form does not change");
      await w.type(page, "5");
      await w.save(page);
      if (seen === "77") await until(() => w.closed(page), "saved over the count it showed");
      else await page.getByText(w.conflict).first().waitFor();
      assert.deepEqual([seen, saves().at(-1).status, value(w.B)], seen === "77" ? ["77", 200, "5"] : ["10", 409, "77"]);
    });
  test("a re-read that lands after the form opens, before typing, ends in the conflict", w.app, async (page) => {
    elsewhere(w.item(w.B), w.field, "77");
    const list = hold(reads);
    await count(w, page, w.A, "3");
    await until(() => list.arrived === 1, "re-read");
    await w.openItem(page, w.B);
    list.release();
    await settle();
    assert.equal(await w.openShown(page), "10");
    await w.type(page, "5");
    await w.save(page);
    await page.getByText(w.conflict).first().waitFor();
    assert.deepEqual([saves().at(-1).status, value(w.B)], [409, "77"]);
  });
  test("opening the next form cancels the re-read it makes useless", w.app, async (page) => {
    const all = hold(/^GET /);
    const each = w.app === "salon" ? 2 : 1; // the salon also reads links and observations
    for (const [i, name] of [w.A, w.B, w.A].entries()) {
      await count(w, page, name, String(3 + i));
      await until(() => w.closed(page), "closed");
      await until(() => all.arrived === each * (i + 1), "re-read");
      assert.equal(all.cancelled, each * i, "only the newest re-read is still running");
    }
    all.release();
    await until(async () => (await w.shown(page, w.A)) === "5", "list");
    await settle();
    assert.equal(all.cancelled, each * 2);
    assert.equal(await page.locator("[role=alert]").count(), 0);
  });
  test("two people on one item: the second save is refused and shows the other count", w.app, async (page) => {
    await w.openItem(page, w.A);
    elsewhere(w.item(w.A), w.field, "77");
    await w.type(page, "5");
    await w.save(page);
    await page.getByText(w.conflict).first().waitFor();
    assert.equal(value(w.A), "77");
    await w.close(page);
    await until(async () => (await w.shown(page, w.A)) === "77", "current count");
  });
  test("a lost answer keeps the attempt; its replay waits for the list and never shows the old result", w.app, async (page) => {
    const lost = hold(writes, "lose");
    await count(w, page, w.A, "3");
    await until(() => lost.arrived === 1, "save reached the server");
    lost.release();
    await w.retry(page).waitFor();
    await until(() => w.retry(page).isEnabled(), "retry offered");
    assert.ok(await page.evaluate((k) => sessionStorage.getItem(k), w.pendingKey));
    elsewhere(w.item(w.A), w.field, "77");
    const list = hold(reads);
    await w.retry(page).click();
    await until(() => list.arrived === 1, "re-read before closing");
    await settle();
    assert.equal(await w.closed(page), false, "a replay must not close the form");
    list.release();
    await until(() => w.closed(page), "closed after the list");
    assert.equal(await w.shown(page, w.A), "77");
    const [a, b] = saves();
    assert.equal(a.body.request_id, b.body.request_id);
    assert.equal(value(w.A), "77");
  });
  test("reload in the middle of a save restores the attempt and replays it once", w.app, async (page) => {
    const reply = hold(writes);
    await count(w, page, w.A, "3");
    await until(() => reply.arrived === 1, "save reached the server");
    page.on("dialog", (d) => d.accept());
    await page.reload();
    reply.release();
    await w.retry(page).waitFor();
    elsewhere(w.item(w.A), w.field, "77");
    await w.retry(page).click();
    await until(() => w.closed(page), "closed");
    assert.equal(await w.shown(page, w.A), "77");
    assert.equal(saves()[0].body.request_id, saves()[1].body.request_id);
    assert.equal(w.item(w.A).revision, 4);
  });
  test("a failed refresh says the list is out of date and blocks saving until it is read", w.app, async (page) => {
    const list = hold(reads, 503);
    await count(w, page, w.A, "3");
    await until(() => list.arrived === 1, "re-read");
    list.release();
    await page.getByText(w.stale).waitFor();
    assert.equal(await w.shown(page, w.A), "3");
    const edit = page.locator(".kitchen-row button.kitchen-count, .salon-row button.salon-count-action").first();
    assert.equal(await edit.isDisabled(), true);
    await page.getByRole("button", { name: "Volver a intentar" }).click();
    await until(async () => !(await page.getByText(w.stale).count()), "warning gone");
    assert.equal(await edit.isEnabled(), true);
  });
  test("a refresh cut short by opening another item is made again when it closes", w.app, async (page) => {
    const list = hold(reads, 503);
    await count(w, page, w.A, "3");
    await until(() => w.closed(page), "closed");
    await until(() => list.arrived === 1, "first re-read");
    await w.openItem(page, w.B);
    await w.close(page);
    await until(() => list.arrived === 2, "re-read owed");
    list.release();
    await page.getByText(w.stale).waitFor();
  });
}
test("a new ingredient appears at once", "kitchen", async (page) => {
  const list = hold(reads);
  await page.getByRole("button", { name: "+ Añadir ingrediente" }).click();
  await page.fill("#ingredient-name", "Zapallo");
  await page.fill("#ingredient-quantity", "4");
  await page.locator(".kitchen-save").click();
  await until(() => kitchen.closed(page), "closed");
  assert.equal(await kitchen.shown(page, "Zapallo"), "4");
  await count(kitchen, page, "Zapallo", "6");
  await until(() => kitchen.closed(page), "second closed");
  assert.equal(saves()[1].body.expected_revision, 1);
  list.release();
});
test("a supplier receipt closes at once", "salon", async (page) => {
  const list = hold(reads);
  await page.getByRole("button", { name: "Ingreso de proveedor" }).click();
  await page.selectOption("#receipt-item", "salon_a");
  await page.fill("#receipt-quantity", "2");
  await page.locator(".salon-submit").click();
  await until(() => salon.closed(page), "closed");
  assert.equal(await salon.shown(page, "Agua"), "12");
  list.release();
});
test("a new item still waits: the server may have linked it", "salon", async (page) => {
  const list = hold(reads);
  await page.getByRole("button", { name: "Añadir artículo" }).click();
  await page.fill("#salon-create-name", "Zumo");
  await page.locator(".salon-submit").click();
  await until(() => list.arrived === 1, "re-read");
  await settle();
  assert.equal(await salon.closed(page), false);
  list.release();
  await until(() => salon.closed(page), "closed after the list");
});

let failed = 0;
for (const t of tests.filter((x) => x.name.includes(process.argv[2] ?? ""))) {
  reset();
  errors.length = 0;
  let page;
  try {
    page = await open(t.app);
    log.length = 0;
    await t.run(page);
    assert.deepEqual(errors, []);
    console.log("✔ " + t.name);
  } catch (e) {
    failed++;
    console.log("✖ " + t.name + "\n    " + String(e.message).split("\n").slice(0, 4).join("\n    "));
  }
  for (const h of holds) h.release();
  await page?.context().close();
}
await browser.close();
server.close();
await rm(out, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
