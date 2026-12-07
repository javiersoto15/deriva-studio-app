// Portion preview helpers (handoff §13). The preview never saves anything.
import { parseDecimal } from "./format";
import type { Ingredient, PortionInput, Recipe } from "./types";

export type DraftLine = { stock_item_id: string; unit: string; quantityText: string };
export type PortionIssue = { field: string; message: string };

export function portionIssues(yieldText: string, lines: DraftLine[], ingredients: Ingredient[]): PortionIssue[] {
  const out: PortionIssue[] = [];
  const y = parseDecimal(yieldText);
  if (!y || Number(y) <= 0) out.push({ field: "yield", message: "El rinde debe ser mayor que 0" });
  if (lines.length === 0) out.push({ field: "lines", message: "Agrega al menos un ingrediente" });
  if (lines.length > 100) out.push({ field: "lines", message: "Máximo 100 ingredientes por receta" });
  const seen = new Map<string, number>();
  lines.forEach((l, i) => {
    const ing = ingredients.find((x) => x.id === l.stock_item_id);
    if (!l.stock_item_id) return out.push({ field: `line-${i}`, message: "Elige el ingrediente" });
    if (seen.has(l.stock_item_id))
      return out.push({ field: `line-${i}`, message: `${ing?.name ?? "Este ingrediente"} aparece dos veces · suma las cantidades` });
    seen.set(l.stock_item_id, i);
    const q = parseDecimal(l.quantityText);
    if (!q || Number(q) <= 0) out.push({ field: `line-${i}`, message: "Cantidad mayor que 0" });
    if (ing && !ing.unit) out.push({ field: `line-${i}`, message: "El ingrediente no tiene unidad de stock" });
  });
  return out;
}

/** Saved recipe → `recipe_id` only; draft → yield + lines in the canonical stock unit. */
export function portionInput(args: {
  serviceDate: string;
  recipeId: string | null;
  yieldText: string;
  lines: DraftLine[];
  netPrice: number | null;
  fee: number | null;
}): PortionInput {
  const input: PortionInput = { service_date: args.serviceDate };
  if (args.recipeId) input.recipe_id = args.recipeId;
  else {
    input.yield_portions = parseDecimal(args.yieldText) ?? args.yieldText;
    input.lines = args.lines.map((l) => ({
      stock_item_id: l.stock_item_id,
      unit: l.unit,
      quantity: parseDecimal(l.quantityText) ?? l.quantityText,
    }));
  }
  if (args.netPrice !== null && args.netPrice !== undefined) input.net_selling_price_clp = args.netPrice;
  if (args.fee !== null && args.fee !== undefined) input.variable_fee_clp = args.fee;
  return input;
}

/** Version identity: a dish, or a dated ME course + option. */
export function recipeKey(r: Pick<Recipe, "menu_item_id" | "executive_date" | "course" | "option">): string {
  return r.menu_item_id ? `menu:${r.menu_item_id}` : `executive:${r.executive_date}:${r.course}:${r.option}`;
}
