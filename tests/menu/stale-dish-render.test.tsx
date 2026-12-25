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

// staleDishCss() can only blank what the server HTML marks.
test("every dish and price on the entrance is marked for staleDishCss", () => {
  const menu = {
    closed_today: false,
    featured: [{ item_id: "latte", kind: "new", group_id: "cafe" }],
    sections: [{ id: "cafeteria", title: "Cafetería", items: [{ id: "latte", name: "Latte", price_clp: 3000 }, { id: "mocha", name: "Mocha", price_clp: 3500 }] }]
  } as unknown as PublicMenuView;
  const html = renderToStaticMarkup(<CartaA menu={menu} locale="es" initialView={{ kind: "entrance" }} />);
  const dishes = html.match(/<button[^>]*data-dish=.*?<\/button>/g) ?? [];
  assert.equal(dishes.length, 3, "rail card + two index rows");
  assert.equal(html.match(/\$\s?3\.\d{3}/g)?.length, 3, "no price outside a marked dish");
  for (const dish of dishes) assert.match(dish, /<span data-price=""[^>]*>\$\s?3\.\d{3}<\/span>/);
});
