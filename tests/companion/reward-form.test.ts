import assert from "node:assert/strict";
import test from "node:test";
import type { AdminReward } from "../../app/(admin)/miembros/_components/data";
import { draftErrors, draftOf, rewardBody } from "../../app/(admin)/miembros/_components/rewardForm";

const reward: AdminReward = {
  id: "free_classic_coffee",
  name: "Café clásico",
  points_cost: 600,
  reward_type: "item",
  item_quantity: 1,
  eligible_section: "espresso",
  eligible_item_ids: ["americano", "capuccino"],
  active: true,
  translations: {
    "es-CL": { name: "Café clásico", available_label: "", locked_label_template: "%d PUNTOS", expiry_label: "" },
    en: { name: "Classic coffee", available_label: "", locked_label_template: "", expiry_label: "" }
  }
};

test("an untouched reward sends nothing", () => {
  assert.deepEqual(rewardBody(draftOf(reward), reward), {});
});

test("a PATCH carries only the changed fields, nested copy included", () => {
  const draft = draftOf(reward);
  draft.cost = "650";
  draft.copy.en.name = "House coffee";
  assert.deepEqual(rewardBody(draft, reward), { points_cost: 650, translations: { en: { name: "House coffee" } } });
});

test("clearing the selectors sends the empty values the API uses to clear them", () => {
  const draft = { ...draftOf(reward), section: " ", items: "" };
  assert.deepEqual(rewardBody(draft, reward), { eligible_section: "", eligible_item_ids: [] });
});

test("a new reward sends its name, cost and filled copy only", () => {
  const draft = draftOf();
  draft.cost = "300";
  draft.copy["es-CL"].name = " Galleta ";
  assert.deepEqual(rewardBody(draft), {
    name: "Galleta",
    points_cost: 300,
    item_quantity: 1,
    active: true,
    translations: { "es-CL": { name: "Galleta" } }
  });
});

test("cost, quantity and the %d template are checked before sending", () => {
  const draft = { ...draftOf(reward), cost: "0", quantity: "1.5" };
  draft.copy.en.locked_label_template = "points";
  assert.deepEqual(Object.keys(draftErrors(draft)).sort(), ["copy", "cost", "quantity"]);
  assert.deepEqual(draftErrors(draftOf(reward)), {});
});

test("a translation needs its own name, as the API requires", () => {
  const draft = draftOf(reward);
  draft.copy["pt-BR"].available_label = "DISPONÍVEL";
  assert.deepEqual(Object.keys(draftErrors(draft)), ["copy"]);
  draft.copy["pt-BR"].name = "Café clássico";
  assert.deepEqual(draftErrors(draft), {});
});
