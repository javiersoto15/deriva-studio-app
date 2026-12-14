import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SalonWorkspace } from "../../app/(admin)/stock-salon/_components/SalonWorkspace";
import { LinkExceptions } from "../../app/(admin)/stock-salon/_components/SalonOperations";
import { CreateEditor } from "../../app/(admin)/stock-salon/_components/SalonEditors";
import { normalizeItem } from "../../src/salon-stock/model";
import {
  compatibleLocations,
  linkExceptions,
  linkSources,
  productInLocation,
  productMatches,
  type OperationsSnapshot,
} from "../../src/salon-stock/operations";
import { readPending, writePending } from "../../src/salon-stock/pending";
import {
  EXPECTED_WITHDRAWAL_TAKERS,
  type Location,
  type SalonItem,
} from "../../src/salon-stock/types";

const P = (n: number) => `product_${String(n).repeat(32).slice(0, 32)}`;
const item = (
  id: string,
  location: Location,
  name: string,
  unit: string | null,
  product_id?: string,
  package_note = "",
): SalonItem => ({
  id,
  name,
  location,
  category: "bebidas",
  category_label: "Bebidas",
  category_is_inferred: false,
  quantity: "5",
  unit,
  package_note,
  source_markers: [],
  source_notes: [],
  source_line: "",
  source_row_id: "t",
  source_section: null,
  observation: { observed_at: null, date: null, period: null, precision: "unknown", source: null },
  revision: 1,
  updated_at: "2026-12-14T18:00:00Z",
  ...(product_id ? { product_id } : {}),
});
const storeWater = item("salon_sw", "storage", "Agua sin gas", "unidades", P(1));
const fridgeWater = item("salon_fw", "fridge", "Agua sin gas", "unidades", P(1));
const storeCoke = item("salon_sc", "storage", "Coca-Cola Zero", "latas", P(2), "lata 350 ml");
const fridgeCola = item("salon_fk", "fridge", "Coca Zero lata", "latas", P(3), "lata 350 ml");
const fridgeGinger = item("salon_fg", "fridge", "Ginger Ale", "unidades", P(4));
const storeGinger = item("salon_sg", "storage", "Ginger Ale", "cajas", P(5));
const storeBigCoke = item("salon_sb", "storage", "Coca-Cola Zero 1,5 L", "latas", P(6), "botella 1,5 L");
const cleanDet = item("salon_cd", "cleaning", "Detergente", "unidades", P(7));
const noUnit = item("salon_fn", "fridge", "Limonada", null, P(8));
const items = [storeWater, fridgeWater, storeCoke, fridgeCola, fridgeGinger, storeGinger, storeBigCoke, cleanDet, noUnit];
const links = [{ source_item_id: "salon_sw", destination_item_id: "salon_fw" }];

test("items carry an optional opaque product_id; old records without it still parse", () => {
  const { product_id: _, ...old } = storeWater;
  assert.equal(normalizeItem(old).product_id, undefined);
  assert.equal(normalizeItem(storeWater).product_id, P(1));
  assert.equal(normalizeItem({ ...storeWater, product_id: null }).product_id, undefined);
  assert.throws(() => normalizeItem({ ...storeWater, product_id: "" }));
  assert.throws(() => normalizeItem({ ...storeWater, product_id: 4 }));
});

test("product sharing: storage↔fridge and storage↔cleaning only, never a duplicate in the location", () => {
  assert.deepEqual([...compatibleLocations("storage")], ["fridge", "cleaning"]);
  assert.deepEqual([...compatibleLocations("fridge")], ["storage"]);
  assert.deepEqual([...compatibleLocations("cleaning")], ["storage"]);
  assert.equal(productInLocation(items, P(1), "fridge")?.id, "salon_fw");
  // Agua already exists in fridge: not offered again there.
  assert.deepEqual(productMatches(items, "fridge", "agua"), []);
  // Creating in Bodega offers fridge/cleaning products not yet in Bodega.
  assert.deepEqual(productMatches(items, "storage", "deter").map((i) => i.id), ["salon_cd"]);
  // Fridge never offers cleaning products, and needs 2+ typed characters.
  assert.deepEqual(productMatches(items, "fridge", "d"), []);
  assert.deepEqual(productMatches(items, "fridge", "deter"), []);
  // Items without a unit are never offered.
  assert.deepEqual(productMatches(items, "storage", "limon"), []);
});

test("link exceptions list unlinked fridge then cleaning items", () => {
  assert.deepEqual(linkExceptions(items, links).map((i) => i.id), [
    "salon_fk",
    "salon_fg",
    "salon_fn",
    "salon_cd",
  ]);
});

test("manual link search: same non-empty unit, compatible package note, not feeding another fridge item", () => {
  const cola = linkSources(fridgeCola, items, links, "");
  // Same unit 'latas' but the 1,5 L bottle has a different package note.
  assert.deepEqual(cola.compatible.map((i) => i.id), ["salon_sc"]);
  assert.deepEqual(linkSources(fridgeCola, items, links, "pepsi").matches, []);
  // Ginger: Bodega counts cajas, fridge unidades → only same-unit Agua, which already feeds the fridge.
  assert.deepEqual(linkSources(fridgeGinger, items, links, "").compatible, []);
  // Package notes must match exactly after trimming: case and absence count.
  const upper = { ...storeCoke, id: "salon_su", package_note: "Lata 350 ml" };
  const bare = { ...storeCoke, id: "salon_sx", package_note: "" };
  const spaced = { ...storeCoke, id: "salon_sy", package_note: "  lata 350 ml " };
  assert.deepEqual(
    linkSources(fridgeCola, [...items, upper, bare, spaced], links, "").compatible.map((i) => i.id).sort(),
    ["salon_sc", "salon_sy"],
  );
  // A missing unit never links.
  assert.deepEqual(linkSources(noUnit, items, links, "").compatible, []);
  // Bodega water may still feed cleaning (another location).
  const det = linkSources(cleanDet, items, links, "agua");
  assert.deepEqual(det.matches.map((i) => i.id), ["salon_sw"]);
});

test("pending create keeps product_id exactly; an empty product_id is refused", () => {
  const map = new Map<string, string>();
  const s = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  const create = {
    kind: "create" as const,
    payload: {
      name: "Detergente",
      location: "storage" as const,
      category: "limpieza",
      category_label: "Limpieza",
      unit: "unidades",
      package_note: "",
      quantity: null,
      request_id: "same",
      product_id: P(7),
    },
  };
  writePending(s, "u", create);
  assert.deepEqual(readPending(s, "u"), create);
  writePending(s, "u", { ...create, payload: { ...create.payload, product_id: "" } });
  assert.equal(readPending(s, "u"), null);
});

const ops = (can_confirm_links: boolean): OperationsSnapshot => ({
  items,
  links,
  observations: [],
  can_confirm_links,
});

test("link exceptions flow: list → manual search → explicit confirmation, no preselection", () => {
  const render = (draft: { destinationId: string; sourceId: string; query: string }) =>
    renderToStaticMarkup(
      createElement(LinkExceptions, {
        exceptions: linkExceptions(items, links),
        items,
        links,
        draft,
        locked: false,
        onChange: () => {},
        onConfirm: () => {},
      }),
    );
  const list = render({ destinationId: "", sourceId: "", query: "" });
  assert.ok(list.includes("Coca Zero lata"));
  assert.ok(list.includes(">Buscar en Bodega<"));
  assert.ok(!list.includes("Confirmar vínculo"));
  const search = render({ destinationId: "salon_fk", sourceId: "", query: "" });
  assert.ok(search.includes("1 de 1 artículos de Bodega contados en latas."));
  assert.ok(search.includes("Coca-Cola Zero"));
  assert.ok(!search.includes("Coca-Cola Zero 1,5 L"));
  assert.ok(!search.includes("Confirmar vínculo"));
  const ginger = render({ destinationId: "salon_fg", sourceId: "", query: "" });
  assert.ok(ginger.includes("No hay artículos de Bodega disponibles contados en unidades."));
  const missing = render({ destinationId: "salon_fn", sourceId: "", query: "" });
  assert.ok(missing.includes("no tiene unidad de conteo"));
  const confirm = render({ destinationId: "salon_fk", sourceId: "salon_sc", query: "" });
  assert.ok(confirm.includes(">Confirmar vínculo<"));
  assert.ok(confirm.includes("Confirma solo si es el mismo producto"));
});

test("only managers see Vínculos pendientes; staff never get a link action", () => {
  const snap = { items, now: "2026-12-14T18:00:00Z", withdrawal_takers: [...EXPECTED_WITHDRAWAL_TAKERS] };
  const html = (can: boolean) =>
    renderToStaticMarkup(
      createElement(SalonWorkspace, {
        initialSnapshot: snap,
        initialLocation: "fridge",
        initialOperations: ops(can),
      }),
    );
  assert.ok(html(true).includes("Vínculos pendientes (4)"));
  assert.ok(!html(false).includes("Vínculos pendientes"));
});

test("create from an existing product copies its fields read-only and blocks duplicates", () => {
  const draft = {
    name: "Agua sin gas",
    location: "storage" as Location,
    category: "bebidas",
    categoryLabel: "Bebidas",
    unit: "unidades",
    packageNote: "",
    quantity: "",
    productFrom: "",
  };
  const render = (d: typeof draft) =>
    renderToStaticMarkup(
      createElement(CreateEditor, {
        draft: d,
        items,
        locked: false,
        onChange: () => {},
        onExisting: () => {},
        onSubmit: () => {},
      }),
    );
  const typed = render({ ...draft, name: "Deter", location: "storage" });
  assert.ok(typed.includes("¿Ya existe en otra ubicación?"));
  assert.ok(typed.includes("Usar Detergente · Limpieza · unidades"));
  const picked = render({ ...draft, name: "Detergente", productFrom: "salon_cd", location: "storage" });
  assert.ok(picked.includes("Mismo producto que Detergente en Limpieza"));
  assert.ok(/id="salon-create-unit"[^>]*readOnly|readonly/.test(picked));
  // Only Bodega is a valid location for a cleaning product.
  assert.ok(picked.includes('<option value="storage"'));
  assert.ok(!picked.includes('<option value="fridge"'));
  // Fridge water picked while viewing fridge → duplicate blocked.
  const dup = render({ ...draft, productFrom: "salon_sw", location: "fridge" });
  assert.ok(dup.includes("Este producto ya existe en Refrigerador"));
  assert.ok(/<button[^>]*disabled=""[^>]*>Crear artículo/.test(dup));
});
