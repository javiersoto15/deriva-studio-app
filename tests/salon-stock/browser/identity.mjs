// Browser verification for /stock-salon operations. LOCAL ONLY.
// Renders the real SalonWorkspace; every /api/salon-stock call goes through the real
// Next BFF (NEXT, default :3108) to the real local backend on a disposable fixture DB.
// Only Firebase sign-in is replaced (firebase-stub.ts → local static dev tokens).
// The one lost-response case uses page.route to drop a delivered response: labelled MOCK.
//
//   NEXT=http://127.0.0.1:3108 node tests/salon-stock/browser/identity.mjs
import assert from "node:assert/strict";
import { startSalon } from "./harness.mjs";

const { evidence, server, browser, errors, ops, log, open, shot, noOverflow, button, saw, api } = await startSalon(
  "docs/verification/2026-12-14-salon-identity",
);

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
await button(page, "Contar y reponer").click();
await page.getByText("Vincúlalos desde «Vínculos pendientes»").waitFor();
assert.equal(await page.getByRole("button", { name: /Vincular con|Confirmar vínculo/ }).count(), 0);
await shot(page, "02-refill-unlinked-manager-390");
await page.keyboard.press("Escape");
await page.close();
page = await open(390, "as=staff&loc=fridge");
assert.equal(await page.getByRole("button", { name: /Vínculos pendientes/ }).count(), 0);
await button(page, "Contar y reponer").click();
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
