import type { components } from "./schema";

type Offer = Pick<components["schemas"]["MyReward"],
  "points_cost" | "item_quantity" | "eligible_section" | "eligible_item_ids">;

export function redemptionTerms(reward: Offer) {
  return {
    expected_points_cost: reward.points_cost,
    expected_item_quantity: reward.item_quantity,
    expected_eligible_section: reward.eligible_section ?? "",
    expected_eligible_item_ids: [...(reward.eligible_item_ids ?? [])]
  };
}
