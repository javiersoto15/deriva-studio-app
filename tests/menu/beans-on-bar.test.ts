import assert from "node:assert/strict";
import test from "node:test";

import {
  resolveBeanShelf,
  type PublicMenuBean
} from "../../app/(landing)/menu/_components/beans-on-bar";

// "Granos en barra hoy" — view-only bean shelf on /menu (Paper "Granos B3 · solo
// vista", founder-approved 2026-11-27). Backend owns membership, order, copy and
// stock status; the frontend only hides incomplete beans and counts.

const yirga: PublicMenuBean = {
  id: "bean_yirgacheffe",
  name: "Yirgacheffe",
  origin: "Etiopía · Yirgacheffe",
  description: "Acidez cítrica y un cuerpo cremoso, envolvente.",
  notes: ["jazmín", "té negro", "chocolate negro"],
  stock_status: "in_stock",
  process: "Lavado",
  variety: "Heirloom",
  altitude: "1.700–2.200 msnm",
  harvest: "2023–2024",
  served_in: ["Pour Over", "Coffee Flight"]
};

const house: PublicMenuBean = {
  id: "bean_house",
  name: "House Blend",
  origin: "Nicaragua · Colombia · Kenia",
  description: "Acidez brillante y cuerpo completo.",
  notes: ["durazno", "avellana", "caramelo"],
  stock_status: "unknown"
};

const decaf: PublicMenuBean = {
  id: "bean_decaf",
  name: "México Descafeinado",
  origin: "México · Chiapas",
  description: "Descafeinado al agua de montaña.",
  notes: ["canela", "vainilla"],
  stock_status: "out_of_stock"
};

function menuWith(beans?: PublicMenuBean[]) {
  // Only `beans` matters to the resolver; the rest of the view is irrelevant.
  return { sections: [], ...(beans ? { beans } : {}) } as never;
}

test("no beans block → empty shelf (ships dark until the backend sends it)", () => {
  assert.deepEqual(resolveBeanShelf(menuWith()), { beans: [], available: 0 });
  assert.deepEqual(resolveBeanShelf(menuWith([])), { beans: [], available: 0 });
});

test("keeps backend order and counts sold-out beans as not on the bar", () => {
  const shelf = resolveBeanShelf(menuWith([yirga, decaf, house]));
  assert.deepEqual(
    shelf.beans.map((b) => b.name),
    ["Yirgacheffe", "México Descafeinado", "House Blend"]
  );
  assert.equal(shelf.available, 2); // unknown stock still shows as on the bar
  assert.equal(shelf.beans[1].soldOut, true);
  assert.equal(shelf.beans[2].soldOut, false);
});

test("a bean missing origin, name, description or notes stays off the shelf", () => {
  const broken: PublicMenuBean[] = [
    { ...yirga, id: "a", origin: "  " },
    { ...yirga, id: "b", name: "" },
    { ...yirga, id: "c", description: "" },
    { ...yirga, id: "d", notes: ["", "  "] }
  ];
  const shelf = resolveBeanShelf(menuWith([...broken, house]));
  assert.deepEqual(shelf.beans.map((b) => b.id), ["bean_house"]);
  assert.equal(shelf.available, 1);
});

test("ficha facts come in a fixed order and only when sent", () => {
  const [full, bare] = resolveBeanShelf(menuWith([yirga, house])).beans;
  assert.deepEqual(full.facts.map((f) => f.key), ["variety", "altitude", "process", "harvest"]);
  assert.equal(full.facts[1].value, "1.700–2.200 msnm");
  assert.deepEqual(full.servedIn, ["Pour Over", "Coffee Flight"]);
  assert.deepEqual(bare.facts, []);
  assert.deepEqual(bare.servedIn, []);
});

test("text is rendered verbatim, only trimmed", () => {
  const [bean] = resolveBeanShelf(
    menuWith([{ ...house, name: " House Blend ", notes: [" durazno ", "", "caramelo"] }])
  ).beans;
  assert.equal(bean.name, "House Blend");
  assert.deepEqual(bean.notes, ["durazno", "caramelo"]);
});
