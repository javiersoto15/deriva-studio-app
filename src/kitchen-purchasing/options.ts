// Menú Ejecutivo option identity (pilot rule, coordinator-approved 2026-12-07).
// 1. Prefer the exact `option` saved on the effective dated recipe.
// 2. Only for a NEW option, derive an ID with optionSlug(), shared by recipe
//    saving and sales evidence so costing joins. Never regenerate an ID that
//    was read from the backend, and never re-slug when a label is edited.
import type { Course, ExecutiveCourseName, Recipe } from "./types";

export const OPTION_ID = /^[A-Za-z0-9_-]{1,100}$/;

export function optionSlug(label: string): string {
  return label
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100)
    .replace(/-+$/g, "");
}

export type OptionChoice = {
  /** Exact identifier sent to the backend. */
  id: string;
  label: string;
  /** "recipe": read from an effective recipe; "new": derived for a new option. */
  source: "recipe" | "new";
};

/** Recipe-backed options for one ME date + course, exact IDs only. */
export function recipeOptions(recipes: Recipe[], date: string, course: Course): OptionChoice[] {
  const seen = new Set<string>();
  const out: OptionChoice[] = [];
  for (const r of recipes) {
    if (r.executive_date !== date || r.course !== course || !r.option || seen.has(r.option)) continue;
    seen.add(r.option);
    out.push({ id: r.option, label: humanizeOption(r.option), source: "recipe" });
  }
  return out;
}

/** Recipe-backed options plus the published course names no recipe covers yet. */
export function courseOptions(
  recipes: Recipe[],
  courseNames: ExecutiveCourseName[],
  date: string,
  course: Course,
): { fromRecipes: OptionChoice[]; published: OptionChoice[] } {
  const fromRecipes = recipeOptions(recipes, date, course);
  const published = courseNames
    .filter((c) => c.course === course)
    .map((c) => ({ id: optionSlug(c.name), label: c.name, source: "new" as const }))
    .filter((o) => o.id && !fromRecipes.some((r) => r.id === o.id));
  return { fromRecipes, published };
}

export function humanizeOption(id: string): string {
  const words = id.replace(/[-_]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : id;
}

export type NewOptionResult =
  | { ok: true; choice: OptionChoice }
  | { ok: false; message: string };

/**
 * Validates a new option label within (date, course). Rejects an empty slug
 * and a slug that collides with a different existing option label.
 */
export function newOption(label: string, existing: OptionChoice[]): NewOptionResult {
  const trimmed = label.trim();
  const id = optionSlug(trimmed);
  if (!id || !OPTION_ID.test(id))
    return { ok: false, message: "Escribe el nombre de la opción con letras o números." };
  const clash = existing.find((o) => o.id === id);
  if (clash && clash.source === "recipe")
    return { ok: true, choice: clash }; // same identity as a saved recipe: reuse it exactly
  if (clash && clash.label.trim().toLowerCase() !== trimmed.toLowerCase())
    return { ok: false, message: `“${trimmed}” se confunde con “${clash.label}”. Usa un nombre distinto.` };
  return { ok: true, choice: { id, label: trimmed, source: "new" } };
}
