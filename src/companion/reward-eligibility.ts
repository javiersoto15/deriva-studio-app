import type { PublicMenuView, RewardDetailed } from "../api/hooks";

type Selectors = Pick<RewardDetailed, "eligible_section" | "eligible_item_ids"> &
  Partial<Pick<RewardDetailed, "id" | "locale">>;

// These two seeded scopes describe benefits, not a list of products.
// Keep the backend selector unchanged. A different reward using the same
// section must not inherit these terms.
const benefitScopes = {
  "es-CL": { bakery: "Pastelería o panadería", event: "Cata de origen" },
  en: { bakery: "Pastry or bakery", event: "Origin tasting" },
  "pt-BR": { bakery: "Confeitaria ou padaria", event: "Degustação de origem" }
};
export type Eligibility = {
  /** Localized menu names: the section, then its products. */
  section: string | null;
  items: string[];
  /** False when a selector has no name in the menu, so staff must confirm it. */
  complete: boolean;
};

// Reward selectors that spell a menu id differently. Sections "bakery" and
// "event" stay unmapped on purpose: the menu has no section that means the same.
const ALIASES: Record<string, string> = { capuccino: "cappuccino" };
const key = (id: string) => {
  const plain = id.trim().toLowerCase().replaceAll("_", "-");
  return ALIASES[plain] ?? plain;
};

/** Names what a reward covers. Null when the reward sets no limit. */
export function rewardEligibility(reward: Selectors, menu: PublicMenuView | undefined): Eligibility | null {
  const wanted = reward.eligible_item_ids ?? [];
  if (!reward.eligible_section && wanted.length === 0) return null;

  if (wanted.length === 0) {
    const scope = reward.id === "free_pastry" && reward.eligible_section === "bakery" ? "bakery"
      : reward.id === "origin_tasting_access" && reward.eligible_section === "event" ? "event" : null;
    if (scope) return { section: (benefitScopes[reward.locale ?? "es-CL"] ?? benefitScopes["es-CL"])[scope], items: [], complete: true };
  }

  const sections = new Map<string, string>();
  const products = new Map<string, string>();
  for (const section of menu?.sections ?? []) {
    sections.set(key(section.id), section.title);
    for (const item of section.items ?? []) products.set(item.id, item.name);
    for (const subgroup of section.subgroups ?? []) {
      sections.set(key(subgroup.id), subgroup.label);
      for (const item of subgroup.items ?? []) products.set(item.id, item.name);
    }
  }

  const section = reward.eligible_section ? sections.get(key(reward.eligible_section)) ?? null : null;
  // Legacy selectors collide with real menu IDs (capuccino is Mate and
  // coffee_flight is Pre-Infusion). Translate only for the original rewards.
  const items = wanted.flatMap((id) => {
    const legacy = (!reward.id || reward.id === "free_classic_coffee") && id === "capuccino" ||
      (!reward.id || reward.id === "coffee_flight_reward") && id === "coffee_flight";
    return products.get(legacy ? key(id) : id) ?? [];
  });
  // Named products are the limit; the section only matters when there are none.
  const complete = wanted.length ? items.length === wanted.length : section !== null;
  return { section, items: [...new Set(items)], complete };
}
