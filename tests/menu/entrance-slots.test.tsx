import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { PublicMenuView } from "../../src/api/server";

const require = createRequire(__filename);
(globalThis as typeof globalThis & { React: typeof React }).React = React;
require.extensions[".css"] = (module) => {
  module.exports = { __esModule: true, default: new Proxy({}, { get: (_target, name) => String(name) }) };
};

const { CartaA } = require("../../app/(landing)/menu/_components/carta-a/CartaA.tsx") as typeof import("../../app/(landing)/menu/_components/carta-a/CartaA");
const { entranceSlots, staleEntranceCss } = require("../../app/(landing)/menu/_components/carta-a/entrance-slots.ts") as typeof import("../../app/(landing)/menu/_components/carta-a/entrance-slots");

type Dish = { id: string; name?: string; price_clp?: number; available?: boolean; origin_options?: object[] };
const latte: Dish = { id: "latte", name: "Latte", price_clp: 3000 };
const mocha: Dish = { id: "mocha", name: "Mocha", price_clp: 3500 };
const carta = (hot: Dish[], cold: Dish[] = [latte], extra: object = {}) =>
  ({
    closed_today: false,
    featured: [{ item_id: "mocha", kind: "new", group_id: "cafe" }],
    sections: [
      { id: "hot", title: "Calientes", group: { id: "cafe", label: "Café" }, items: hot, offers: [{ id: "duo", title: "Dúo" }] },
      { id: "cold", title: "Fríos", items: cold }
    ],
    ...extra
  }) as unknown as PublicMenuView;
const saved = carta([latte, mocha]);

/** Slots blanked, and dishes that say "precio por confirmar". */
function blanked(live: PublicMenuView | null, from = saved) {
  const [hidden = "", heard = ""] = staleEntranceCss(from, live).split("}");
  const slots = (css: string) => [...css.matchAll(/\[data-slot="([^"]+)"\]/g)].map((m) => m[1]);
  return { hidden: slots(hidden), heard: slots(heard) };
}

test("an unchanged menu blanks nothing", () => {
  assert.equal(staleEntranceCss(saved, structuredClone(saved)), "");
});

test("a new price is blanked, and its dish says so", () => {
  assert.deepEqual(blanked(carta([{ ...latte, price_clp: 3300 }, mocha])), { hidden: ["price hot latte"], heard: ["hot latte"] });
});

test("each copy of a dish listed twice is checked", () => {
  assert.deepEqual(blanked(carta([latte, mocha], [{ ...latte, price_clp: 3300 }])).hidden, ["price cold latte"]);
});

test("a rename and a sold-out dish coming back blank the dish", () => {
  assert.ok(blanked(carta([{ ...latte, name: "Flat White" }, mocha])).hidden.includes("hot latte"));
  assert.ok(blanked(saved, carta([{ ...latte, available: false }, mocha])).hidden.includes("hot latte"));
});

test("a single price that became per-origin is blanked", () => {
  const perOrigin = { ...latte, origin_options: [{ id: "a", label: "A", price_clp: 1 }, { id: "b", label: "B", price_clp: 2 }] };
  assert.deepEqual(blanked(carta([perOrigin, mocha])).hidden, ["price hot latte"]);
});

test("a removed dish blanks every count it changes, without announcing its price", () => {
  const { hidden, heard } = blanked(carta([latte]));
  assert.deepEqual(hidden.sort(), ["count cafe", "hot mocha", "price hot mocha", "price rail mocha", "rail mocha", "total"]);
  assert.deepEqual(heard, []);
});

test("a new dish blanks the counts", () => {
  assert.deepEqual(blanked(carta([latte, mocha, { id: "cortado", name: "Cortado" }])).hidden, ["total", "count cafe"]);
});

test("a closed day shows the closed pill; a stale closed notice is blanked", () => {
  const closed = carta([latte, mocha], [latte], { closed_today: true, closed_label: "Feriado" });
  assert.match(staleEntranceCss(saved, closed), /^\[data-closed-pill\]\{display:inline-flex!important\}$/);
  assert.deepEqual(blanked(saved, closed).hidden, ["closed"]);
});

test("the server HTML marks every slot, and no price sits outside one", () => {
  const render = (menu: PublicMenuView) =>
    renderToStaticMarkup(<CartaA menu={menu} locale="es" initialView={{ kind: "entrance" }} unconfirmed />);
  for (const menu of [saved, carta([latte, mocha], [latte], { closed_today: true, closed_label: "Feriado" })]) {
    const html = render(menu);
    const marked = new Set([...html.matchAll(/data-slot="([^"]+)"/g)].map((m) => m[1]));
    assert.deepEqual([...marked].sort(), [...entranceSlots(menu).keys()].sort());
    assert.equal(html.match(/\$\s?3\.\d{3}/g)?.length, html.match(/data-slot="price [^"]+"[^>]*>\$/g)?.length);
  }
  assert.match(render(saved), /data-closed-pill="" style="display:none"/);
});
