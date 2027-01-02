import assert from "node:assert/strict";
import test from "node:test";
import type { PublicMenuView } from "../../src/api/hooks";
import { rewardEligibility } from "../../src/companion/reward-eligibility";

const menu = {
  sections: [
    {
      id: "cafeteria",
      title: "Coffee",
      subgroups: [
        { id: "espresso", label: "Espresso", items: [{ id: "americano", name: "Americano" }, { id: "cappuccino", name: "Cappuccino" }] },
        { id: "filtrados", label: "Filter", items: [{ id: "coffee-flight", name: "Coffee Flight" }] }
      ]
    },
    { id: "pasteleria", title: "Pastry and Sweets", items: [{ id: "pie-limon", name: "Lemon pie" }] }
  ]
} as unknown as PublicMenuView;

test("resolves the current reward selectors to localized menu names", () => {
  assert.deepEqual(rewardEligibility({ eligible_section: "espresso", eligible_item_ids: ["americano", "capuccino"] }, menu), {
    section: "Espresso", items: ["Americano", "Cappuccino"], complete: true
  });
  assert.deepEqual(rewardEligibility({ eligible_item_ids: ["coffee_flight"] }, menu), {
    section: null, items: ["Coffee Flight"], complete: true
  });
});

test("sections missing from the menu are never guessed", () => {
  for (const eligible_section of ["bakery", "event"]) {
    assert.deepEqual(rewardEligibility({ eligible_section }, menu), { section: null, items: [], complete: false });
  }
});

test("a known section does not hide a product without a name", () => {
  const result = rewardEligibility({ eligible_section: "espresso", eligible_item_ids: ["americano", "retired-drink"] }, menu);
  assert.deepEqual(result, { section: "Espresso", items: ["Americano"], complete: false });
});

test("no selectors means no limit; no menu means staff confirm", () => {
  assert.equal(rewardEligibility({ eligible_section: "", eligible_item_ids: [] }, menu), null);
  assert.equal(rewardEligibility({ eligible_section: "espresso" }, undefined)?.complete, false);
});

test("seeded benefits map only their exact reward and selector, without inventing menu items", () => {
  const pastry = { id: "free_pastry", eligible_section: "bakery" };
  assert.deepEqual(rewardEligibility(pastry, undefined), {
    section: "Pastelería o panadería", items: [], complete: true
  });
  assert.equal(rewardEligibility({ ...pastry, locale: "en" }, menu)?.section, "Pastry or bakery");
  assert.equal(rewardEligibility({ id: "origin_tasting_access", eligible_section: "event", locale: "pt-BR" }, menu)?.section,
    "Degustação de origem");
  assert.equal(rewardEligibility({ ...pastry, eligible_section: "event" }, menu)?.complete, false);
  assert.equal(rewardEligibility({ ...pastry, eligible_item_ids: ["missing"] }, menu)?.complete, false);
});

test("legacy rewards stay distinct from similarly spelled modern menu IDs", () => {
  const collision = { sections: [{ id: "drinks", items: [
    { id: "coffee-flight", name: "Coffee Flight" }, { id: "coffee_flight", name: "Pre-Infusion" },
    { id: "cappuccino", name: "Cappuccino" }, { id: "capuccino", name: "Mate" }
  ] }] } as unknown as PublicMenuView;
  const items = (id: string, selector: string) =>
    rewardEligibility({ id, eligible_item_ids: [selector] }, collision)?.items;
  assert.deepEqual(items("free_classic_coffee", "capuccino"), ["Cappuccino"]);
  assert.deepEqual(items("coffee_flight_reward", "coffee_flight"), ["Coffee Flight"]);
  assert.deepEqual(items("new", "coffee_flight"), ["Pre-Infusion"]);
  assert.deepEqual(items("new", "capuccino"), ["Mate"]);
});
