// Kitchen depletion & reconciliation (Contribución › Inventario del período).
// Pure functions only. Report-only: nothing here writes to the stock ledger.
//
// Contract (backend openapi.yaml @ 9db1158 + internal/kitchencosting/report.go):
//  - stock[] rows carry decimal strings; a blank/omitted field is UNKNOWN and an
//    explicit "0" is CONFIRMED NONE. We never pre-fill zeros.
//  - observed = opening + received + transfer_in − transfer_out − supplier_returns − closing,
//    only when all six are known; expected = known recipe use + waste + staff_use.
//  - quantities match ^\d+(\.\d{1,3})?$ ; stock_item_id is unique per request.
import type { HistoryEntry } from "../kitchen-stock/types";
import type { ContributionReport, ContributionInput, Ingredient } from "./types";

/** Backend KitchenStockDepletion (generated from openapi.yaml @ 9db1158). */
export type ReportDepletion = NonNullable<ContributionReport["depletion"]>[number];
export type StockInputRow = NonNullable<ContributionInput["stock"]>[number];

export const STOCK_FIELDS = [
  { key: "opening", label: "Inicial", hint: "Conteo al empezar el período" },
  { key: "received", label: "Recibido", hint: "Lo que llegó en el período" },
  { key: "transfer_in", label: "Traspaso entrada", hint: "Desde otro local o barra" },
  { key: "transfer_out", label: "Traspaso salida", hint: "Hacia otro local o barra" },
  { key: "supplier_returns", label: "Devuelto a proveedor", hint: "" },
  { key: "closing", label: "Final", hint: "Conteo al cerrar el período" },
  { key: "waste", label: "Merma", hint: "Botado o vencido" },
  { key: "staff_use", label: "Consumo del equipo", hint: "Comida del personal" },
] as const;
export type StockField = (typeof STOCK_FIELDS)[number]["key"];

/** Where an opening/closing figure came from: an explicit pick from the ledger. */
export type CountSource = { revision: number; created_at: string; actor: string; value: string; window: string };

export type StockDraftRow = {
  stock_item_id: string;
  name: string;
  /** Canonical stock unit from the kitchen catalog at the time it was added. */
  unit: string;
  /** Raw text the operator typed, per field. "" = unknown. */
  values: Record<StockField, string>;
  sources: Partial<Record<"opening" | "closing", CountSource>>;
};

const emptyValues = (): Record<StockField, string> =>
  Object.fromEntries(STOCK_FIELDS.map((f) => [f.key, ""])) as Record<StockField, string>;

export function newStockRow(ingredient: Ingredient): StockDraftRow | null {
  if (!ingredient.unit?.trim()) return null;
  return { stock_item_id: ingredient.id, name: ingredient.name, unit: ingredient.unit.trim(), values: emptyValues(), sources: {} };
}

// ---------- Chilean decimal parsing ----------
export type ParsedQuantity = { ok: true; value: string | null } | { ok: false; message: string };

/**
 * Stock quantity in es-CL: comma is the decimal mark, dot groups thousands.
 *   "" → unknown · "0" → 0 · "1,5" → 1.5 · "1500" / "1.500,25" → 1500 / 1500.25
 *   "2.5" → 2.5 (a single dot with 1–2 decimals can only be a decimal)
 *   "1.500" → REJECTED: could be 1500 or 1,5 — the operator must disambiguate.
 * At most 3 decimals and 999.999.999,999 (backend MaxQuantity). Never negative; no inner spaces.
 */
export function parseStockQuantity(input: string): ParsedQuantity {
  const t = input.trim();
  if (!t) return { ok: true, value: null };
  if (/\s/.test(t)) return { ok: false, message: "Sin espacios: escribe 1500 o 1,5" };
  if (/^-/.test(t)) return { ok: false, message: "No puede ser negativo" };
  let normalized: string | null = null;
  if (/^\d+$/.test(t)) normalized = t;
  else if (/^\d+,\d+$/.test(t)) normalized = t.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) normalized = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3}){2,}$/.test(t)) normalized = t.replace(/\./g, "");
  else if (/^\d+\.\d{3}$/.test(t)) return { ok: false, message: `Ambiguo: escribe ${t.replace(".", "")} o ${t.replace(".", ",")}` };
  else if (/^\d+\.\d{1,2}$/.test(t) || /^\d+\.\d{4,}$/.test(t)) normalized = t;
  if (normalized === null) return { ok: false, message: "Usa solo números, con coma para decimales" };
  const [whole, frac = ""] = normalized.split(".");
  if (frac.length > 3) return { ok: false, message: "Máximo 3 decimales" };
  const w = whole.replace(/^0+(?=\d)/, "");
  const f = frac.replace(/0+$/, "");
  // Backend kitchenstock.MaxQuantity = 999.999.999,999.
  if (w.length > 9) return { ok: false, message: "Máximo 999.999.999,999" };
  return { ok: true, value: f ? `${w}.${f}` : w };
}

// ---------- payload ----------
export type RowIssue = { field: StockField | "row"; message: string };

export function rowIssues(row: StockDraftRow): RowIssue[] {
  const out: RowIssue[] = [];
  for (const f of STOCK_FIELDS) {
    const p = parseStockQuantity(row.values[f.key]);
    if (!p.ok) out.push({ field: f.key, message: p.message });
  }
  if (!row.unit.trim()) out.push({ field: "row", message: "El ingrediente no tiene unidad de stock" });
  return out;
}

export function stockIssues(rows: StockDraftRow[]): RowIssue[] {
  const seen = new Set<string>();
  const out: RowIssue[] = [];
  for (const r of rows) {
    if (seen.has(r.stock_item_id)) out.push({ field: "row", message: `${r.name} aparece dos veces` });
    seen.add(r.stock_item_id);
    out.push(...rowIssues(r));
  }
  return out;
}

/** Exact backend rows. Unknown fields are OMITTED (never "0"); confirmed zero is "0". */
export function buildStock(rows: StockDraftRow[]): StockInputRow[] {
  return rows.map((r) => {
    const out: StockInputRow = { stock_item_id: r.stock_item_id, unit: r.unit };
    for (const f of STOCK_FIELDS) {
      const p = parseStockQuantity(r.values[f.key]);
      if (p.ok && p.value !== null) out[f.key] = p.value;
    }
    return out;
  });
}

/** Re-sync canonical units with the live catalog; returns rows whose unit changed. */
export function unitDrift(rows: StockDraftRow[], catalog: Ingredient[]): { row: StockDraftRow; unit: string | null }[] {
  return rows.flatMap((r) => {
    const live = catalog.find((i) => i.id === r.stock_item_id);
    if (!live) return [{ row: r, unit: null }];
    return (live.unit ?? "").trim() !== r.unit ? [{ row: r, unit: live.unit ?? null }] : [];
  });
}

// ---------- ledger evidence (read-only) ----------
const SANTIAGO = "America/Santiago";
export function santiagoDate(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: SANTIAGO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

/** Physical counts the operator can pick for opening/closing: set or create with a known after. */
export function countCandidates(entries: HistoryEntry[]): HistoryEntry[] {
  return entries.filter((e) => (e.mode === "set" || e.mode === "create") && e.after !== null);
}

/** Where a count sits relative to the report window, by Santiago date. */
export function countPlacement(e: Pick<HistoryEntry, "created_at">, from: string, to: string): "before" | "start" | "inside" | "end" | "after" {
  const d = santiagoDate(e.created_at);
  if (d < from) return "before";
  if (d > to) return "after";
  if (d === from) return "start";
  if (d === to) return "end";
  return "inside";
}

export type MovementEvidence = { entries: HistoryEntry[]; added: string; subtracted: string; addCount: number; subtractCount: number };

/** add/subtract ledger rows inside [from, to] (Santiago). Free-text reasons are NOT classified. */
export function windowMovements(entries: HistoryEntry[], from: string, to: string): MovementEvidence {
  const inside = entries.filter((e) => (e.mode === "add" || e.mode === "subtract") && santiagoDate(e.created_at) >= from && santiagoDate(e.created_at) <= to);
  let add = 0n, sub = 0n, addCount = 0, subtractCount = 0;
  for (const e of inside) {
    const milli = toMilli(e.amount);
    if (milli === null) continue;
    if (e.mode === "add") { add += milli; addCount++; } else { sub += milli; subtractCount++; }
  }
  return { entries: inside, added: fromMilli(add), subtracted: fromMilli(sub), addCount, subtractCount };
}

/** True when history pages reach back to (or past) the window start, so evidence is complete. */
export function historyCoversWindow(entries: HistoryEntry[], hasMore: boolean, from: string): boolean {
  if (!hasMore) return true;
  const oldest = entries[entries.length - 1];
  return Boolean(oldest && santiagoDate(oldest.created_at) < from);
}

function toMilli(v: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,3}))?$/.exec(v.trim());
  return m ? BigInt(m[1]) * 1000n + BigInt((m[2] ?? "").padEnd(3, "0") || "0") : null;
}
function fromMilli(n: bigint): string {
  const w = n / 1000n, f = (n % 1000n).toString().padStart(3, "0").replace(/0+$/, "");
  return f ? `${w}.${f}` : `${w}`;
}

/** Apply an explicit count pick. Editing the field by hand later drops the source. */
export function pickCount(row: StockDraftRow, field: "opening" | "closing", e: HistoryEntry, from: string, to: string): StockDraftRow {
  const value = e.after!;
  return {
    ...row,
    values: { ...row.values, [field]: value.replace(".", ",") },
    sources: { ...row.sources, [field]: { revision: e.revision, created_at: e.created_at, actor: e.actor, value, window: `${from}:${to}` } },
  };
}

export function editValue(row: StockDraftRow, field: StockField, text: string): StockDraftRow {
  const sources = { ...row.sources };
  if (field === "opening" || field === "closing") delete sources[field];
  return { ...row, values: { ...row.values, [field]: text }, sources };
}

/** A picked count whose window no longer matches the current dates needs review. */
export function staleSources(row: StockDraftRow, from: string, to: string): ("opening" | "closing")[] {
  return (["opening", "closing"] as const).filter((f) => row.sources[f] && row.sources[f]!.window !== `${from}:${to}`);
}

// ---------- results ----------
export const DEPLETION_GAPS: Record<string, string> = {
  recipe_stock_unit_conflict: "La receta usa otra unidad que el stock",
  negative_observed_depletion: "Consumo observado negativo: revisa conteos y recepciones",
  stock_balance_or_movement_missing: "Falta inicial, final, recibido, traspasos o devoluciones",
  internal_use_or_waste_missing: "Falta merma o consumo del equipo",
  stock_observation_missing: "Se usa en recetas pero no tiene conteo",
  service_days_missing: "Faltan días de servicio",
  ingredient_price_missing: "Falta precio de ingrediente",
};

export function depletionRows(report: ContributionReport): ReportDepletion[] {
  return report.depletion ?? [];
}

export function gapsFor(report: ContributionReport, stockItemId: string): { code: string; label: string; detail?: string }[] {
  return (report.gaps ?? [])
    .filter((g) => g.source_id === stockItemId && g.code && g.code !== "ingredient_price_missing")
    .map((g) => ({ code: g.code!, label: DEPLETION_GAPS[g.code!] ?? g.code!, detail: g.detail }));
}

/** Ingredients the recipes used that the operator did not count: actionable "add" list. */
export function uncountedUsed(report: ContributionReport): string[] {
  return [...new Set((report.gaps ?? []).filter((g) => g.code === "stock_observation_missing" && g.source_id).map((g) => g.source_id!))];
}

// ── Draft binding ─────────────────────────────────────────────────────────
// Every observed quantity (typed or picked) belongs to one report window.
// The draft stores the window it was entered for; a date change never
// silently carries the values into another period.

export type StockDraft = { window: string; rows: StockDraftRow[] };
export const windowKey = (from: string, to: string) => `${from}:${to}`;

export function hasValues(rows: StockDraftRow[]): boolean {
  return rows.some((r) => STOCK_FIELDS.some((f) => r.values[f.key].trim() !== ""));
}

/**
 * - "bound": the draft belongs to this window.
 * - "free": no quantities yet, so binding to the current window is safe.
 * - "mismatch": quantities were entered for another window and need explicit
 *   reconfirmation (or clearing) before they can be submitted.
 */
export function draftBinding(draft: StockDraft, from: string, to: string): "bound" | "free" | "mismatch" {
  if (!hasValues(draft.rows)) return "free";
  return draft.window === windowKey(from, to) ? "bound" : "mismatch";
}

/** Clears every quantity and picked source but keeps the chosen ingredients. */
export function clearValues(rows: StockDraftRow[]): StockDraftRow[] {
  return rows.map((r) => ({ ...r, values: Object.fromEntries(STOCK_FIELDS.map((f) => [f.key, ""])) as StockDraftRow["values"], sources: {} }));
}

export function readDraft(raw: string | null | undefined): StockDraft | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Partial<StockDraft>;
    if (typeof d?.window !== "string" || !Array.isArray(d.rows)) return null;
    return { window: d.window, rows: d.rows };
  } catch {
    return null;
  }
}

/**
 * Accepts only the latest request, and only while the inputs it was sent
 * with are still the current inputs.
 */
export function createRequestGate() {
  let seq = 0;
  return {
    begin: () => ++seq,
    isLatest: (token: number) => token === seq,
  };
}
