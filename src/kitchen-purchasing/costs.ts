// Pure display logic for "Costos de carta". Every number comes from the
// backend snapshot/timeline (contract.gen.ts); nothing here prices a dish.
// Unknown is never zero: absent values render as labelled states.
import type { Chip } from "./copy";
import { dateLabel, money, percent } from "./format";
import type {
  CostCoverage,
  CostNoEffectReason,
  CostTimeline,
  CostTimelineEvent,
  MenuCostItem,
  MenuCostLastChange,
} from "./types";

export const CATEGORY_LABELS: Record<string, string> = {
  breakfast: "Desayuno",
  savory: "Salados",
  entree: "Platos",
  dessert: "Postres",
  coffee: "Café",
  beverage: "Bebidas",
};
export const categoryLabel = (id: string) => CATEGORY_LABELS[id] ?? id;

export const COVERAGE_LABELS: Record<CostCoverage, string> = {
  costed: "Con costo",
  missing_prices: "Falta precio",
  no_recipe: "Sin receta",
  outside_kitchen: "Fuera de cocina",
};

export function coverageChip(item: Pick<MenuCostItem, "coverage" | "missing_stock_item_ids">): Chip {
  switch (item.coverage) {
    case "costed":
      return { label: "Con costo", tone: "ok" };
    case "missing_prices": {
      const n = item.missing_stock_item_ids.length;
      return { label: n > 0 ? `Falta precio · ${n}` : "Falta precio", tone: "blocking" };
    }
    case "no_recipe":
      return { label: "Sin receta", tone: "attention" };
    case "outside_kitchen":
      return { label: "Fuera de cocina · barra", tone: "muted" };
  }
}

/** Portion cost cell: a value only when the backend says the dish is costed. */
export function costCell(item: Pick<MenuCostItem, "coverage" | "portion_cost_clp">): string {
  if (item.coverage === "outside_kitchen") return "no aplica";
  return money(item.portion_cost_clp);
}

export function foodCostCell(item: Pick<MenuCostItem, "coverage" | "food_cost_pct">): string {
  if (item.coverage !== "costed" || item.food_cost_pct === null) return "—";
  return percent(item.food_cost_pct);
}

export const NO_EFFECT_COPY: Record<CostNoEffectReason, string> = {
  same_unit_price: "mismo precio unitario",
  superseded_by_newer_issue: "más antigua que la factura vigente; no la reemplaza",
  incomplete_coverage: "aún falta precio en otros insumos",
  offsetting_cost_changes: "cambios que se compensan",
  rounded_to_same_cost: "redondea al mismo costo",
  recipe_not_effective: "la receta no estaba vigente",
  issue_after_service_date: "emitida después de la fecha consultada",
};

const signed = (n: number) => (n > 0 ? "+" : "") + money(n);
const signedPct = (p: string | null) => {
  if (p === null) return "";
  const n = Number(p);
  if (!Number.isFinite(n)) return "";
  return ` · ${n > 0 ? "+" : n < 0 ? "−" : ""}${percent(String(Math.abs(n)))}`;
};

export type ChangeText = { main: string; tone: "up" | "down" | "flat" | "muted"; detail: string };

/** "Última aprobación" cell. last_change is the latest relevant approval, which may have had no effect. */
export function lastChangeText(change: MenuCostLastChange | null): ChangeText {
  if (!change) return { main: "sin comparación", tone: "muted", detail: "" };
  const when = `aprob. ${dateLabel(change.approved_at)}`;
  switch (change.kind) {
    case "first_cost":
      return { main: "sin comparación", tone: "muted", detail: `primer costo · ${when}` };
    case "no_effect":
      return {
        // "$0" only when both costs exist; an approval on an incomplete recipe has no cost to compare.
        main: change.change_clp === 0 ? "sin efecto · $0" : "sin efecto",
        tone: "flat",
        detail: `${when}${change.no_effect_reason ? " · " + NO_EFFECT_COPY[change.no_effect_reason] : ""}`,
      };
    case "increase":
    case "decrease": {
      if (change.change_clp === null) return { main: "sin dato", tone: "muted", detail: when };
      return {
        main: signed(change.change_clp) + signedPct(change.change_pct),
        tone: change.change_clp > 0 ? "up" : change.change_clp < 0 ? "down" : "flat",
        detail: when,
      };
    }
  }
}

export type CoverageFilter = "all" | "pending" | CostCoverage;
const ORDER: Record<CostCoverage, number> = { missing_prices: 0, no_recipe: 1, costed: 2, outside_kitchen: 3 };

/** Search + category + coverage, "falta acción primero", then name. Never drops an item silently. */
export function filterItems(
  items: MenuCostItem[],
  opts: { query?: string; category?: string; coverage?: CoverageFilter },
): MenuCostItem[] {
  const q = normalize(opts.query ?? "");
  return items
    .filter((i) => !q || normalize(i.name).includes(q))
    .filter((i) => !opts.category || i.category_id === opts.category)
    .filter((i) => {
      const c = opts.coverage ?? "all";
      if (c === "all") return true;
      if (c === "pending") return i.coverage === "missing_prices" || i.coverage === "no_recipe";
      return i.coverage === c;
    })
    .sort((a, b) => ORDER[a.coverage] - ORDER[b.coverage] || a.name.localeCompare(b.name, "es"));
}

export function normalize(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function categoriesIn(items: MenuCostItem[]): string[] {
  const order = Object.keys(CATEGORY_LABELS);
  return [...new Set(items.map((i) => i.category_id))].sort(
    (a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99),
  );
}

// ---------- history ----------

/** Santiago calendar date arithmetic on YYYY-MM-DD strings. */
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function dayIndex(from: string, date: string): number {
  return Math.round((Date.parse(date + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / 86_400_000);
}

export const RANGES = [
  { id: "30", label: "30 días", days: 30 },
  { id: "90", label: "90 días", days: 90 },
  { id: "365", label: "Todo", days: 366 },
] as const;
export type RangeId = (typeof RANGES)[number]["id"];

export function rangeFor(id: RangeId, today: string): { from: string; to: string } {
  const days = RANGES.find((r) => r.id === id)!.days;
  return { from: addDays(today, -(days - 1)), to: today };
}

/** The day a timeline event lands on: approval day, or the point's service date. */
export function eventDay(e: CostTimelineEvent): string {
  return e.approved_on ?? e.point.service_date;
}

export type StepPoint = { day: string; cost: number | null };

/**
 * Chart series: one closing cost per dated point (the backend's shared daily
 * close), seeded with the baseline. null = gap (sin dato), never 0. Pending
 * invoices and recipe annotations never create steps.
 */
export function stepSeries(t: CostTimeline): StepPoint[] {
  const out: StepPoint[] = [{ day: t.from, cost: t.baseline.cost_clp }];
  const byDay = new Map<string, number | null>();
  for (const e of t.events) {
    if (e.type === "pending_invoice" || e.type === "recipe_version") continue;
    if (e.type === "gap") {
      byDay.set(e.point.service_date, null);
      continue;
    }
    if (e.closing_cost_clp !== undefined) byDay.set(eventDay(e), e.closing_cost_clp);
  }
  for (const day of [...byDay.keys()].sort()) {
    if (day < t.from) continue;
    out.push({ day, cost: byDay.get(day)! });
  }
  return out;
}

export type HistorySummary = {
  today: number | null;
  todaySince: string | null;
  low: { cost: number; day: string } | null;
  high: { cost: number; day: string } | null;
  first: number | null;
  change: number | null;
  approvals: number;
  noEffect: number;
  pending: number;
};

export function historySummary(t: CostTimeline): HistorySummary {
  const series = stepSeries(t);
  const known = series.filter((p): p is { day: string; cost: number } => p.cost !== null);
  const last = series[series.length - 1];
  let todaySince: string | null = null;
  for (let i = series.length - 1; i >= 0; i--) {
    if (i === 0 || series[i - 1].cost !== series[i].cost) {
      todaySince = series[i].day;
      break;
    }
  }
  const low = known.reduce<{ cost: number; day: string } | null>((m, p) => (!m || p.cost < m.cost ? p : m), null);
  const high = known.reduce<{ cost: number; day: string } | null>((m, p) => (!m || p.cost > m.cost ? p : m), null);
  const first = known[0]?.cost ?? null;
  const today = last?.cost ?? null;
  const sources = t.events.flatMap((e) => (e.type === "invoice_approval" ? (e.sources ?? []) : []));
  return {
    today,
    todaySince: today === null ? null : todaySince,
    low,
    high,
    first,
    change: first !== null && today !== null ? today - first : null,
    approvals: sources.length,
    noEffect: sources.filter((s) => s.effect === "no_effect").length,
    pending: t.events.filter((e) => e.type === "pending_invoice").length,
  };
}

/** Change table rows, newest first: pending → approvals/eligibility/recipe → gaps. */
export function historyRows(t: CostTimeline): CostTimelineEvent[] {
  return [...t.events].sort((a, b) => {
    const pa = a.type === "pending_invoice" ? 1 : 0;
    const pb = b.type === "pending_invoice" ? 1 : 0;
    if (pa !== pb) return pb - pa;
    return eventDay(b).localeCompare(eventDay(a));
  });
}

export function eventDelta(e: CostTimelineEvent): ChangeText {
  if (e.type === "pending_invoice") return { main: "—", tone: "muted", detail: "no cambia el costo hasta que se apruebe" };
  if (e.type === "recipe_version") {
    const v = e.recipe_version;
    return { main: "—", tone: "muted", detail: v?.to ? `receta v${v.to.version} desde ${dateLabel(v.to.effective_from)}` : "cambio de receta" };
  }
  if (e.type === "gap") return { main: "sin dato", tone: "muted", detail: "" };
  const src = e.sources ?? [];
  if (e.change_clp === null || e.change_clp === undefined) {
    if (e.previous_cost_clp === null || e.previous_cost_clp === undefined)
      return { main: "sin comparación", tone: "muted", detail: e.new_cost_clp != null ? `primer costo ${money(e.new_cost_clp)}` : "" };
    return { main: "sin dato", tone: "muted", detail: "" };
  }
  if (e.change_clp === 0) {
    const reason = src.find((s) => s.no_effect_reason)?.no_effect_reason;
    return { main: "sin efecto · $0", tone: "flat", detail: reason ? NO_EFFECT_COPY[reason] : "" };
  }
  const pct =
    e.previous_cost_clp && e.previous_cost_clp > 0
      ? signedPct(String(Math.round((e.change_clp / e.previous_cost_clp) * 1000) / 10))
      : "";
  return { main: signed(e.change_clp) + pct, tone: e.change_clp > 0 ? "up" : "down", detail: "" };
}
