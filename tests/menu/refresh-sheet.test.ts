import assert from "node:assert/strict";
import test from "node:test";

import {
  buildDoors,
  groupOffers,
  indexItems,
  refreshSheet,
  staleDishCss,
  type SheetState
} from "../../app/(landing)/menu/_components/carta-a/doors";
import type { ShelfBean } from "../../app/(landing)/menu/_components/beans-on-bar";
import type { PublicMenuView } from "../../src/api/server";

const carta = (price: number, ids = ["latte"]) => {
  const doors = buildDoors({
    sections: [
      {
        id: "cafeteria",
        title: "Cafetería",
        group: { id: "cafe", label: "Café" },
        items: ids.map((id) => ({ id, name: id, price_clp: price })),
        offers: [{ id: "duo", title: "Dúo", price_clp: price }]
      }
    ]
  } as unknown as Pick<PublicMenuView, "sections">);
  return { doors, index: indexItems(doors) };
};
const bean = (soldOut: boolean) => ({ id: "house", name: "House", soldOut }) as ShelfBean;

test("an open sheet takes the live price", () => {
  const before = carta(3000);
  const { doors, index } = carta(3500);
  const item = refreshSheet({ kind: "item", item: before.index.get("latte")!.item, door: "cafe" }, doors, index, undefined);
  assert.equal(item?.kind === "item" && item.item.price_clp, 3500);
  const offer = refreshSheet({ kind: "offer", group: groupOffers(before.doors[0].offers)[0] }, doors, index, undefined);
  assert.equal(offer?.kind === "offer" && offer.group.offers[0].price_clp, 3500);
  const shelf = refreshSheet({ kind: "bean", bean: bean(false) }, doors, index, { beans: [bean(true)] });
  assert.equal(shelf?.kind === "bean" && shelf.bean.soldOut, true);
});

test("a dish that left the carta keeps its open sheet", () => {
  const sheet: SheetState = { kind: "item", item: carta(3000).index.get("latte")!.item, door: "cafe" };
  const { doors, index } = carta(3000, ["mocha"]);
  assert.deepEqual(refreshSheet(sheet, doors, index, undefined), sheet);
});

test("no sheet stays no sheet", () => {
  const { doors, index } = carta(1);
  assert.equal(refreshSheet(null, doors, index, undefined), null);
});

test("without JavaScript, outdated prices and dishes are blanked", () => {
  const menu = (items: object[]) => ({ sections: [{ id: "cafeteria", title: "Cafetería", items }] }) as unknown as PublicMenuView;
  const saved = menu([{ id: "latte", price_clp: 3000 }, { id: "mocha", price_clp: 3500 }, { id: "flat", price_clp: 3200 }]);
  assert.equal(staleDishCss(saved, saved), "");
  assert.equal(
    staleDishCss(saved, menu([{ id: "latte", price_clp: 3300 }, { id: "flat", price_clp: 3200, available: false }])),
    '[data-dish="latte"] [data-price],[data-dish="mocha"],[data-dish="flat"]{visibility:hidden}'
  );
  assert.equal(staleDishCss(saved, null).match(/\[data-dish="\w+"\](?=[,{])/g)?.length, 3, "no carta to show blanks every dish");
});
