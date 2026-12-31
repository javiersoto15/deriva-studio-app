// SumUp sales-import review model (handoff §11). Pure functions only.
//
// The review PUT is a FULL replacement of mappings and evidence, so a draft
// is always rehydrated from the persisted lines before editing — otherwise a
// re-save would silently wipe saved choices, refund links and fees.
import type {
  ExecutiveChoice,
  RefundDisposition,
  SalesEvidence,
  SalesImport,
  SalesLine,
  SalesMapping,
  SalesProduct,
  SalesReview,
} from "./types";

export type Scope =
  | { scope: "menu_item"; menu_item_id: string }
  | { scope: "menu_item"; menu_item_id: "" } // Carta chosen, dish not yet picked
  | { scope: "executive" }
  | { scope: "exclude" };

export type EvidenceDraft = {
  executive_choices?: ExecutiveChoice[];
  refunded_sale_id?: string;
  refund_disposition?: RefundDisposition;
  /** null = explicitly unknown ("sin dato"); undefined = never set. Both send nothing. */
  variable_fees_clp?: number | null;
};

export type SalesDraft = {
  revision: number;
  scopes: Record<string, Scope | null>;
  evidence: Record<string, EvidenceDraft>;
  /** Product keys whose scope could not be recovered on reopen. */
  reselect: string[];
};

export const isReviewed = (imp: Pick<SalesImport, "reviewed_at">) => Boolean(imp.reviewed_at);

/** Every product's lines, in file order, from one pass over the import. */
export function linesByProduct(imp: SalesImport): Map<string, SalesLine[]> {
  const out = new Map<string, SalesLine[]>();
  for (const l of imp.lines ?? []) {
    if (!l.product_key) continue;
    const lines = out.get(l.product_key);
    if (lines) lines.push(l);
    else out.set(l.product_key, [l]);
  }
  return out;
}

/** Groups exclude tips (no product_key) by construction. */
export function groups(imp: SalesImport): SalesProduct[] {
  return (imp.products ?? []).filter((p) => p.key);
}

export function tipSummary(imp: SalesImport): { rows: number; gross_clp: number } {
  let rows = 0;
  let gross = 0;
  for (const l of imp.lines ?? []) {
    if (l.kind !== "tip") continue;
    rows++;
    gross += l.gross_clp ?? l.net_clp;
  }
  return { rows, gross_clp: gross };
}

/** Recover a group's persisted scope from its lines; null when not recoverable. */
export function persistedScope(lines: SalesLine[]): Scope | null {
  if (lines.length === 0) return null;
  if (lines.some((l) => l.excluded)) return { scope: "exclude" };
  for (const l of lines) {
    if (l.kind !== "sale" || !l.sale) continue;
    if (l.sale.executive) return { scope: "executive" };
    if (l.sale.menu_item_id) return { scope: "menu_item", menu_item_id: l.sale.menu_item_id };
  }
  // Refund-only group: refunds never echo menu_item_id/executive.
  return null;
}

function evidenceFromLine(l: SalesLine): EvidenceDraft | null {
  const s = l.sale;
  if (!s || l.kind === "tip" || l.excluded) return null;
  const e: EvidenceDraft = {};
  if (s.executive_choices?.length) e.executive_choices = s.executive_choices.map((c) => ({ ...c }));
  if (s.refunded_sale_id) e.refunded_sale_id = s.refunded_sale_id;
  if (s.refund_disposition) e.refund_disposition = s.refund_disposition as RefundDisposition;
  // The backend omits false/zero fields: no `variable_fee_unknown` flag means
  // the fee was supplied, and an omitted amount then means exactly $0.
  if (!s.variable_fee_unknown) e.variable_fees_clp = s.variable_fees_clp ?? 0;
  return Object.keys(e).length ? e : null;
}

/** Build the editable draft from the last persisted state of the import. */
export function draftFromImport(imp: SalesImport): SalesDraft {
  const scopes: Record<string, Scope | null> = {};
  const reselect: string[] = [];
  const reviewed = isReviewed(imp);
  const byProduct = linesByProduct(imp);
  for (const p of groups(imp)) {
    const scope = reviewed ? persistedScope(byProduct.get(p.key!) ?? []) : null;
    scopes[p.key!] = scope;
    if (reviewed && !scope) reselect.push(p.key!);
  }
  const evidence: Record<string, EvidenceDraft> = {};
  if (reviewed)
    for (const l of imp.lines ?? []) {
      const e = evidenceFromLine(l);
      if (e) evidence[l.id] = e;
    }
  return { revision: imp.revision, scopes, evidence, reselect };
}

export type SaveBlocker = { key: string; name: string; reason: "unassigned" | "dish_missing" };

/** Every group needs a scope (and a dish for Carta). Optional evidence never blocks. */
export function saveBlockers(imp: SalesImport, draft: SalesDraft): SaveBlocker[] {
  const out: SaveBlocker[] = [];
  for (const p of groups(imp)) {
    const s = draft.scopes[p.key!];
    if (!s) out.push({ key: p.key!, name: p.name ?? p.key!, reason: "unassigned" });
    else if (s.scope === "menu_item" && !s.menu_item_id)
      out.push({ key: p.key!, name: p.name ?? p.key!, reason: "dish_missing" });
  }
  return out;
}

export function blockerSentence(blockers: SaveBlocker[]): string {
  if (!blockers.length) return "";
  const names = blockers.slice(0, 3).map((b) => b.name);
  const more = blockers.length > 3 ? ` y ${blockers.length - 3} más` : "";
  const n = blockers.length;
  return `asigna ${n} ${n === 1 ? "grupo" : "grupos"}: ${names.join(", ")}${more}`;
}

/** Refund evidence errors the backend would reject, caught before PUT. */
export function evidenceBlockers(imp: SalesImport, draft: SalesDraft): { line: SalesLine; message: string }[] {
  const out: { line: SalesLine; message: string }[] = [];
  for (const l of imp.lines ?? []) {
    if (l.kind !== "refund") continue;
    const e = draft.evidence[l.id];
    const scope = l.product_key ? draft.scopes[l.product_key] : null;
    if (scope?.scope === "exclude") continue;
    if (e?.refund_disposition === "not_served" && !e.refunded_sale_id)
      out.push({ line: l, message: "“No se sirvió” necesita la venta original vinculada." });
  }
  return out;
}

function sameTarget(a: Scope | null | undefined, b: Scope | null | undefined): boolean {
  if (!a || !b || a.scope !== b.scope || a.scope === "exclude") return false;
  if (a.scope === "menu_item" && b.scope === "menu_item") return Boolean(a.menu_item_id) && a.menu_item_id === b.menu_item_id;
  return true;
}

/**
 * Sales a refund may link to: same resolved dish or scope (possibly another
 * product group), dated no later than the refund. Same group first, newest first.
 */
export function refundCandidates(imp: SalesImport, draft: SalesDraft, refund: SalesLine): SalesLine[] {
  const target = refund.product_key ? draft.scopes[refund.product_key] : null;
  if (!target) return [];
  return (imp.lines ?? [])
    .filter(
      (l) =>
        l.kind === "sale" &&
        l.product_key &&
        l.service_date <= refund.service_date &&
        sameTarget(draft.scopes[l.product_key], target),
    )
    .sort((x, y) => {
      const sx = x.product_key === refund.product_key ? 0 : 1;
      const sy = y.product_key === refund.product_key ? 0 : 1;
      if (sx !== sy) return sx - sy;
      return (y.service_date + (y.service_time ?? "")).localeCompare(x.service_date + (x.service_time ?? ""));
    });
}

/** Build the PUT body. Evidence that no longer fits a group's scope is dropped. */
export function buildReview(imp: SalesImport, draft: SalesDraft): SalesReview {
  const mappings: SalesMapping[] = [];
  for (const p of groups(imp)) {
    const s = draft.scopes[p.key!];
    if (!s) continue;
    if (s.scope === "menu_item") mappings.push({ product_key: p.key!, scope: "menu_item", menu_item_id: s.menu_item_id });
    else mappings.push({ product_key: p.key!, scope: s.scope });
  }
  const evidence: SalesEvidence[] = [];
  for (const l of imp.lines ?? []) {
    if (l.kind === "tip" || !l.product_key) continue;
    const e = draft.evidence[l.id];
    const s = draft.scopes[l.product_key];
    if (!e || !s || s.scope === "exclude") continue;
    const out: SalesEvidence = { line_id: l.id };
    if (typeof e.variable_fees_clp === "number") out.variable_fees_clp = e.variable_fees_clp;
    if (l.kind === "sale" && s.scope === "executive" && e.executive_choices?.length)
      out.executive_choices = e.executive_choices;
    if (l.kind === "refund") {
      if (e.refunded_sale_id) out.refunded_sale_id = e.refunded_sale_id;
      if (e.refund_disposition) out.refund_disposition = e.refund_disposition;
    }
    if (Object.keys(out).length > 1) evidence.push(out);
  }
  return { expected_revision: draft.revision, mappings, evidence };
}

export type SalesFacts = {
  netSales: number;
  tips: { rows: number; gross_clp: number };
  refunds: { total: number; linked: number };
  choices: { total: number; withChoices: number };
  feesKnown: { total: number; known: number };
};

/** Fact strip counts computed from the draft (what will be saved). */
export function salesFacts(imp: SalesImport, draft: SalesDraft): SalesFacts {
  let netSales = 0;
  const refunds = { total: 0, linked: 0 };
  const choices = { total: 0, withChoices: 0 };
  const feesKnown = { total: 0, known: 0 };
  for (const l of imp.lines ?? []) {
    if (l.kind === "tip" || !l.product_key) continue;
    const s = draft.scopes[l.product_key];
    if (s?.scope === "exclude") continue;
    netSales += l.net_clp;
    const e = draft.evidence[l.id];
    feesKnown.total++;
    if (typeof e?.variable_fees_clp === "number") feesKnown.known++;
    if (l.kind === "refund") {
      refunds.total++;
      if (e?.refunded_sale_id) refunds.linked++;
    } else if (s?.scope === "executive") {
      choices.total++;
      if (e?.executive_choices?.length) choices.withChoices++;
    }
  }
  return { netSales, tips: tipSummary(imp), refunds, choices, feesKnown };
}

/** The review the server already holds, serialized to compare drafts against. */
export function persistedReview(imp: SalesImport): string {
  return JSON.stringify(buildReview(imp, draftFromImport(imp)));
}

/**
 * True when the editable draft differs from what the server persisted.
 * Pass `persisted` to reuse it across edits of the same loaded import.
 */
export function draftChanged(imp: SalesImport, draft: SalesDraft, persisted = persistedReview(imp)): boolean {
  return persisted !== JSON.stringify(buildReview(imp, draft));
}
