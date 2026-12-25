// Suggestions that pre-fill a SumUp sales review so the operator confirms
// instead of assigning every group and row by hand. Pure functions only.
//
// Rules (owner request 2026-12-08: "the import should derive the data"):
// - A suggestion only fills what is still empty. Persisted or operator
//   choices are never overwritten.
// - Every suggestion carries a reason shown next to it, and nothing is saved
//   until the operator presses "Guardar revisión".
// - Ambiguity yields no suggestion (two carta items with the same name, a
//   day with several recipe options for a course, an unpublished day).
import { optionSlug, recipeOptions } from "./options";
import type { EvidenceDraft, SalesDraft, Scope } from "./sales";
import { groups, linesByProduct } from "./sales";
import type { Course, ExecutiveChoice, ExecutiveCourseName, MenuItemOption, Recipe, SalesImport, SalesLine } from "./types";

export type ScopeSuggestion = { scope: Scope; reason: string };

/** Carta categories served by the bar: no kitchen recipe behind them. */
const BAR_MENU_CATEGORIES = new Set(["coffee", "beverage"]);
/** SumUp categories that are bar-only when the product is not on the carta. */
const BAR_SUMUP_CATEGORY = /\b(caf[eé]s?|bebidas?|cervezas?|c[oó]cteles?|cocteler[ií]a|mate|t[eé]s?|infusiones|barra|vinos?|jugos?|aguas?)\b/i;
const EXECUTIVE = /ejecutivo/i;

export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Carta items whose name is the SumUp product name, or its prefix followed by
 * a variation ("Americano - Doble", "Latte (avena)"). Longest name wins.
 */
export function menuMatches(productName: string, menu: MenuItemOption[]): MenuItemOption[] {
  const n = normalizeName(productName);
  if (!n) return [];
  let best: MenuItemOption[] = [];
  let bestLen = 0;
  for (const m of menu) {
    const mn = normalizeName(m.name);
    if (!mn || !(n === mn || n.startsWith(mn + " "))) continue;
    if (mn.length > bestLen) {
      best = [m];
      bestLen = mn.length;
    } else if (mn.length === bestLen) best.push(m);
  }
  return best;
}

const isBar = (m: MenuItemOption) => Boolean(m.category && BAR_MENU_CATEGORIES.has(m.category));

export function suggestScope(product: { name?: string; category?: string }, menu: MenuItemOption[]): ScopeSuggestion | null {
  const name = product.name ?? "";
  if (EXECUTIVE.test(name) || EXECUTIVE.test(product.category ?? ""))
    return { scope: { scope: "executive" }, reason: "Menú Ejecutivo" };
  const hits = menuMatches(name, menu);
  if (hits.length > 0 && hits.every(isBar)) return { scope: { scope: "exclude" }, reason: "barra · sin receta de cocina" };
  const ids = new Set(hits.map((h) => h.id));
  if (ids.size === 1) {
    const m = hits[0];
    return { scope: { scope: "menu_item", menu_item_id: m.id }, reason: `coincide con la carta: ${m.name}` };
  }
  if (ids.size > 1) return null; // same name twice on the carta: the operator picks
  if (BAR_SUMUP_CATEGORY.test(product.category ?? ""))
    return { scope: { scope: "exclude" }, reason: `categoría de barra en SumUp (${product.category})` };
  return null;
}

/** Suggestions for every group the draft has not assigned yet. */
export function suggestScopes(imp: SalesImport, draft: SalesDraft, menu: MenuItemOption[]): Record<string, ScopeSuggestion> {
  const out: Record<string, ScopeSuggestion> = {};
  for (const p of groups(imp)) {
    if (draft.scopes[p.key!]) continue;
    const s = suggestScope(p, menu);
    if (s) out[p.key!] = s;
  }
  return out;
}

export type DayMenu = { courses: ExecutiveCourseName[]; recipes: Recipe[] };

const PROTEICA = /proteica/i;
export const PROTEICA_OPTION = optionSlug("Ensalada proteica");
/** A published name offering alternatives ("Ñoquis con bolognesa o pesto") is never one option. */
const ALTERNATIVES = /\s(o|ó)\s/i;
const ORDER: Course[] = ["entrada", "fondo", "bebida", "queque"];

/** Exact option IDs for a course: saved recipe options first, else the published name. */
export function courseOptions(day: DayMenu, date: string, course: Course): string[] {
  const fromRecipes = recipeOptions(day.recipes, date, course).map((o) => o.id);
  if (fromRecipes.length) return fromRecipes;
  const names = day.courses.filter((c) => c.course === course).map((c) => c.name);
  if (names.some((n) => ALTERNATIVES.test(n))) return [];
  return [...new Set(names.map(optionSlug).filter(Boolean))];
}

/**
 * "Ñoquis con bolognesa o pesto" → ["Ñoquis con bolognesa", "Ñoquis con pesto"].
 * Names without a "con A o B" shape come back unchanged.
 */
export function splitAlternatives(name: string): string[] {
  const m = /^(.*?\bcon\s+)(.+?)\s+[oó]\s+(.+)$/i.exec(name.trim());
  if (!m) return [name.trim()];
  return [`${m[1]}${m[2]}`, `${m[1]}${m[3]}`];
}

export type FondoOption = { id: string; label: string };

/**
 * Fondo options an operator can pick for a day's sales: saved recipe options,
 * else the published name (split into its alternatives), plus the proteica.
 * These are only offered, never auto-applied.
 */
export function fondoOptions(day: DayMenu, date: string): FondoOption[] {
  const fromRecipes = recipeOptions(day.recipes, date, "fondo").map((o) => ({ id: o.id, label: o.label }));
  const published = day.courses
    .filter((c) => c.course === "fondo")
    .flatMap((c) => splitAlternatives(c.name))
    .map((label) => ({ id: optionSlug(label), label }))
    .filter((o) => o.id);
  const out: FondoOption[] = [];
  for (const o of fromRecipes.length ? fromRecipes : published) if (!out.some((x) => x.id === o.id)) out.push(o);
  if (!out.some((o) => PROTEICA.test(o.id))) out.push({ id: PROTEICA_OPTION, label: "Ensalada proteica" });
  return out;
}

/**
 * Choices one Ejecutivo sale itself proves, from that day's published menu:
 * - entrada and queque when the day has exactly one option (every ronda includes them);
 * - fondo only when the SumUp row names it (e.g. a "Proteica" variation).
 * The plato del día is never assumed, and the bebida (bar) is never suggested.
 */
export function suggestChoices(line: Pick<SalesLine, "name" | "service_date">, day: DayMenu): ExecutiveChoice[] {
  const date = line.service_date;
  const choices: ExecutiveChoice[] = [];
  for (const course of ["entrada", "queque"] as const) {
    const opts = courseOptions(day, date, course);
    if (opts.length === 1) choices.push({ course, option: opts[0] });
  }
  const name = normalizeName(line.name);
  const named = fondoOptions(day, date)
    .map((o) => o.id)
    .filter((id) => (PROTEICA.test(id) ? PROTEICA.test(name) : name.includes(id.replace(/-/g, " "))));
  if (named.length === 1) choices.push({ course: "fondo", option: named[0] });
  return choices.sort((a, b) => ORDER.indexOf(a.course) - ORDER.indexOf(b.course));
}

/** Merge new choices into existing ones; an existing course choice always wins. */
export function mergeChoices(existing: ExecutiveChoice[] | undefined, add: ExecutiveChoice[]): ExecutiveChoice[] {
  const out = [...(existing ?? [])];
  for (const c of add) if (!out.some((o) => o.course === c.course)) out.push(c);
  return out.sort((a, b) => ORDER.indexOf(a.course) - ORDER.indexOf(b.course));
}

/** Executive sale lines (by draft scope); with `missing`, only those lacking that course. */
export function executiveSales(imp: SalesImport, draft: SalesDraft, missing?: Course): SalesLine[] {
  const out: SalesLine[] = [];
  const byProduct = linesByProduct(imp);
  for (const p of groups(imp)) {
    if (draft.scopes[p.key!]?.scope !== "executive") continue;
    for (const l of byProduct.get(p.key!) ?? []) {
      if (l.kind !== "sale" || l.excluded) continue;
      if (missing && draft.evidence[l.id]?.executive_choices?.some((c) => c.course === missing)) continue;
      out.push(l);
    }
  }
  return out;
}

export type ExecutiveDay = {
  date: string;
  sales: number;
  /** Executive sales of that day still without a fondo. */
  missingFondo: SalesLine[];
  /** Sales whose entrada/queque came from the day's menu. */
  autoFilled: number;
};

/** One row per date with executive sales, oldest first. */
export function executiveDays(imp: SalesImport, draft: SalesDraft, autoChoices: Record<string, ExecutiveChoice[]>): ExecutiveDay[] {
  const byDate = new Map<string, ExecutiveDay>();
  for (const { service_date: date } of executiveSales(imp, draft)) {
    const day = byDate.get(date);
    if (day) day.sales++;
    else byDate.set(date, { date, sales: 1, missingFondo: [], autoFilled: 0 });
  }
  for (const l of executiveSales(imp, draft, "fondo")) byDate.get(l.service_date)!.missingFondo.push(l);
  const dateOf = new Map<string, string>();
  for (const l of imp.lines ?? []) if (Object.hasOwn(autoChoices, l.id) && !dateOf.has(l.id)) dateOf.set(l.id, l.service_date);
  for (const id of Object.keys(autoChoices)) {
    const day = byDate.get(dateOf.get(id)!);
    if (day) day.autoFilled++;
  }
  return [...byDate.keys()].sort().map((date) => byDate.get(date)!);
}

/** Add choices to many lines at once, keeping every course already chosen. */
export function applyChoices(draft: SalesDraft, byLine: Record<string, ExecutiveChoice[]>): SalesDraft {
  const evidence = { ...draft.evidence };
  for (const [id, add] of Object.entries(byLine)) {
    if (!add.length) continue;
    const cur = evidence[id] ?? {};
    evidence[id] = { ...cur, executive_choices: mergeChoices(cur.executive_choices, add) };
  }
  return { ...draft, evidence };
}

/**
 * Parse a fee rate typed as a percentage ("2,95" or "2.95").
 * Returns null when it is not a number between 0 and 20 inclusive.
 */
export function parseFeeRate(text: string): number | null {
  const t = text.trim().replace("%", "").trim();
  if (!/^\d{1,2}([.,]\d{1,3})?$/.test(t)) return null;
  const v = Number(t.replace(",", "."));
  return v >= 0 && v <= 20 ? v : null;
}

/** Sale rows, in assigned non-excluded groups, with no fee yet. Refunds stay per row. */
export function linesNeedingFee(imp: SalesImport, draft: SalesDraft): SalesLine[] {
  return (imp.lines ?? []).filter((l) => {
    if (l.kind !== "sale" || !l.product_key || l.excluded) return false;
    const s = draft.scopes[l.product_key];
    if (!s || s.scope === "exclude") return false;
    return typeof draft.evidence[l.id]?.variable_fees_clp !== "number";
  });
}

/** Fee in CLP for one row: rate % of the gross amount the card was charged. */
export function feeFor(line: Pick<SalesLine, "gross_clp" | "net_clp">, ratePct: number): number {
  const gross = line.gross_clp ?? line.net_clp;
  return Math.round((Math.abs(gross) * ratePct) / 100);
}

/** Set the fee on rows that have none; rows with a fee (even $0) are untouched. */
export function applyFees(draft: SalesDraft, lines: SalesLine[], ratePct: number): SalesDraft {
  const evidence = { ...draft.evidence };
  for (const l of lines) {
    const cur: EvidenceDraft = evidence[l.id] ?? {};
    if (typeof cur.variable_fees_clp === "number") continue;
    evidence[l.id] = { ...cur, variable_fees_clp: feeFor(l, ratePct) };
  }
  return { ...draft, evidence };
}
