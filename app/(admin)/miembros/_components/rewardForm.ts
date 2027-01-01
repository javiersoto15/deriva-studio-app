import { LOCALES, type AdminReward, type Locale, type RewardCopy } from "./data";

export type RewardDraft = {
  cost: string;
  quantity: string;
  section: string;
  items: string;
  active: boolean;
  copy: Record<Locale, RewardCopy>;
};

const EMPTY: RewardCopy = { name: "", available_label: "", locked_label_template: "", expiry_label: "" };

export function draftOf(reward?: AdminReward): RewardDraft {
  const copy = Object.fromEntries(
    LOCALES.map((locale) => [locale, { ...EMPTY, ...reward?.translations?.[locale] }])
  ) as Record<Locale, RewardCopy>;
  if (reward && !copy["es-CL"].name) copy["es-CL"].name = reward.name;
  return {
    cost: reward ? String(reward.points_cost) : "",
    quantity: String(reward?.item_quantity ?? 1),
    section: reward?.eligible_section ?? "",
    items: (reward?.eligible_item_ids ?? []).join(", "),
    active: reward?.active ?? true,
    copy
  };
}

const whole = (value: string) => (/^[1-9]\d*$/.test(value.trim()) ? Number(value.trim()) : null);
const ids = (value: string) => [...new Set(value.split(/[\s,]+/).filter(Boolean))];

export type DraftErrors = Partial<Record<"name" | "cost" | "quantity" | "copy", string>>;

export function draftErrors(draft: RewardDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.copy["es-CL"].name.trim()) errors.name = "Escribe el nombre en español.";
  if (whole(draft.cost) === null) errors.cost = "Escribe un número entero mayor que 0.";
  if (whole(draft.quantity) === null) errors.quantity = "Escribe un número entero mayor que 0.";
  // The server replaces %d with the cost.
  if (LOCALES.some((locale) => draft.copy[locale].locked_label_template.trim() && draft.copy[locale].locked_label_template.split("%d").length !== 2)) {
    errors.copy = "El texto para cuando faltan puntos debe incluir %d una sola vez.";
  } else if (LOCALES.some((locale) => locale !== "es-CL" && !draft.copy[locale].name.trim() && Object.values(draft.copy[locale]).some((value) => value.trim()))) {
    // The API rejects an English or Portuguese translation without its name.
    errors.copy = "Si agregas textos en otro idioma, escribe también el nombre.";
  }
  return errors;
}

type Body = Partial<Omit<AdminReward, "id" | "reward_type" | "translations">> & { translations?: Partial<Record<Locale, Partial<RewardCopy>>> };

/** Everything filled in for a new reward; only what changed for an existing one. */
export function rewardBody(draft: RewardDraft, reward?: AdminReward): Body {
  const before = reward ? draftOf(reward) : null;
  const body: Body = {};
  const name = draft.copy["es-CL"].name.trim();
  if (!reward || name !== reward.name) body.name = name;
  if (draft.cost.trim() !== before?.cost) body.points_cost = Number(draft.cost);
  if (draft.quantity.trim() !== before?.quantity) body.item_quantity = Number(draft.quantity);
  if (draft.section.trim() !== (before?.section ?? "")) body.eligible_section = draft.section.trim();
  if (ids(draft.items).join() !== ids(before?.items ?? "").join()) body.eligible_item_ids = ids(draft.items);
  if (draft.active !== before?.active) body.active = draft.active;
  const translations: NonNullable<Body["translations"]> = {};
  for (const locale of LOCALES) {
    const changed = Object.entries(draft.copy[locale]).filter(
      ([field, value]) => value.trim() !== (before?.copy[locale][field as keyof RewardCopy] ?? "")
    );
    if (changed.length) translations[locale] = Object.fromEntries(changed.map(([field, value]) => [field, value.trim()]));
  }
  if (Object.keys(translations).length) body.translations = translations;
  return body;
}
