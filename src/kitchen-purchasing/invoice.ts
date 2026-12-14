// Invoice line-review model (handoff §4–§5). Pure functions only.
// The client mirrors backend validation to explain what is missing BEFORE a
// PATCH; the backend stays authoritative and its codes win on conflict.
import { compareDelivery, normalizeUnit, receiptUnitCost } from "./receipts";
import type { Invoice, InvoiceHeader, InvoiceLine, InvoiceReview, ReceiptLine, ReviewLine } from "./types";

export type Decision = NonNullable<ReviewLine["decision"]>;
export type StockAction = NonNullable<ReviewLine["stock_action"]>;

/** Editable line. `decision` is null until the operator explicitly chooses. */
export type LineDraft = Omit<ReviewLine, "decision"> & {
  decision: Decision | null;
  /** Local UI: "fixed" uses conversion × invoiced units; "measured" needs evidence. */
  conversionMode: "fixed" | "measured";
  /** Operator explicitly verified OCR-uncertain fields on this line. */
  verified: boolean;
  /** True for a line the operator added (unreadable rows). */
  added: boolean;
};

export type HeaderDraft = InvoiceHeader & { verified: string[] };

// ---------- exact decimal helpers (backend quantities are milli-precision) ----------
function toFraction(value: string): [bigint, bigint] | null {
  const m = value.trim().match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) return null;
  const frac = m[2] ?? "";
  return [BigInt(m[1] + frac), 10n ** BigInt(frac.length)];
}

/** Exact a × b, rendered with ≤3 decimals; null if not representable or invalid. */
export function multiplyDecimal(a: string, b: string): string | null {
  const x = toFraction(a);
  const y = toFraction(b);
  if (!x || !y) return null;
  const num = x[0] * y[0];
  const den = x[1] * y[1];
  const scaled = num * 1000n;
  if (scaled % den !== 0n) return null;
  const milli = scaled / den;
  const whole = milli / 1000n;
  const rest = (milli % 1000n).toString().padStart(3, "0").replace(/0+$/, "");
  return rest ? `${whole}.${rest}` : `${whole}`;
}

export function sameQuantity(a: string | undefined, b: string | undefined): boolean {
  const x = a ? toFraction(a) : null;
  const y = b ? toFraction(b) : null;
  if (!x || !y) return false;
  return x[0] * y[1] === y[0] * x[1];
}

const positive = (q: string | undefined) => {
  const f = q ? toFraction(q) : null;
  return Boolean(f && f[0] > 0n);
};
const validQuantity = (q: string | undefined) => q !== undefined && q !== "" && toFraction(q) !== null;

// ---------- draft construction ----------
export function headerDraft(invoice: Invoice): HeaderDraft {
  return { ...invoice.header, verified: [] };
}

export function lineDraft(line: InvoiceLine): LineDraft {
  const r = line.review;
  if (r) {
    return {
      ...r,
      decision: r.decision,
      conversionMode: r.conversion ? "fixed" : "measured",
      verified: true,
      added: !line.extracted,
    };
  }
  const x = line.extracted;
  const s = line.suggested_mapping;
  const invoiced =
    x?.quantity && s?.conversion ? (multiplyDecimal(x.quantity, s.conversion) ?? "") : "";
  return {
    number: line.number ?? x?.number ?? 0,
    description: x?.description ?? "",
    sku: x?.sku,
    amount_clp: x?.amount_clp ?? 0,
    cost_clp: x?.amount_clp ?? 0,
    exempt: x?.exempt ?? false,
    purchase_unit: x?.unit,
    stock_item_id: s?.stock_item_id,
    stock_unit: s?.stock_unit,
    conversion: s?.conversion,
    mapping_revision: s?.revision,
    invoiced_quantity: invoiced,
    // Received is ALWAYS entered by a person, even on a clean XML read.
    received_quantity: "",
    cost_basis: "net",
    decision: null,
    conversionMode: s?.conversion ? "fixed" : "measured",
    verified: !(x?.uncertain_fields?.length),
    added: !x,
  };
}

export function draftsFromInvoice(invoice: Invoice): LineDraft[] {
  return invoice.lines.map(lineDraft);
}

export function addedLine(existing: LineDraft[]): LineDraft {
  const number = existing.reduce((m, l) => Math.max(m, l.number), 0) + 1;
  return {
    number,
    description: "",
    amount_clp: 0,
    cost_clp: 0,
    exempt: false,
    invoiced_quantity: "",
    received_quantity: "",
    cost_basis: "net",
    decision: "modify",
    conversionMode: "measured",
    verified: true,
    added: true,
  };
}

/** Apply a fixed conversion: invoiced stock quantity = purchased units × factor. */
export function withConversion(line: LineDraft, extractedQuantity: string | undefined, conversion: string): LineDraft {
  const invoiced = extractedQuantity ? multiplyDecimal(extractedQuantity, conversion) : null;
  return { ...line, conversion, conversionMode: "fixed", invoiced_quantity: invoiced ?? line.invoiced_quantity };
}

// ---------- validation mirror ----------
export type LineIssue = { field: string; message: string };

export function lineIssues(
  line: LineDraft,
  extracted: InvoiceLine["extracted"] | undefined,
  syncEnabled: boolean,
  /** True when any line of the invoice is matched to a kitchen receipt. */
  receiptMode = false,
): LineIssue[] {
  const out: LineIssue[] = [];
  const evidence = (line.evidence ?? "").trim();
  if (!line.decision) return [{ field: "decision", message: "Decide: confirmar, modificar o excluir" }];
  if (!line.description.trim()) out.push({ field: "description", message: "Falta la descripción" });
  if (line.decision === "exclude") {
    if (!evidence) out.push({ field: "evidence", message: "Explica por qué se excluye" });
    return out;
  }
  if (extracted?.uncertain_fields?.length && !line.verified)
    out.push({ field: "verified", message: "Verifica los valores dudosos" });
  if (line.receipt_line_id) {
    // Matched to a delivery: quantities, conversion and stock come from the receipt.
    if (!positive(line.billed_quantity) || !line.purchase_unit?.trim())
      out.push({ field: "billed_quantity", message: "Falta lo facturado (cantidad y unidad)" });
    else if (extracted && !billedMatchesDocument(line, extracted) && (line.decision !== "modify" || !evidence))
      out.push({ field: "evidence", message: "Lo facturado difiere del documento: modifica y anota el motivo" });
    if ((line.cost_clp ?? 0) !== line.amount_clp && !evidence)
      out.push({ field: "evidence", message: "El costo difiere del monto: anota el motivo" });
    return out;
  }
  if (receiptMode) {
    out.push({ field: "receipt_line_id", message: "Elige qué llegó de la recepción" });
    return out;
  }
  if (!line.stock_item_id || !line.stock_unit?.trim())
    out.push({ field: "stock_item_id", message: "Elige el ingrediente" });
  if (line.conversionMode === "fixed" && !positive(line.conversion))
    out.push({ field: "conversion", message: "Conversión desconocida" });
  if (!positive(line.invoiced_quantity))
    out.push({ field: "invoiced_quantity", message: "Falta la cantidad facturada en unidad de stock" });
  if (!validQuantity(line.received_quantity))
    out.push({ field: "received_quantity", message: "Ingresa lo recibido (0 si no llegó)" });
  else if (positive(line.invoiced_quantity) && !sameQuantity(line.received_quantity, line.invoiced_quantity) && !evidence)
    out.push({ field: "evidence", message: "Lo recibido difiere: anota el motivo" });
  if (line.conversionMode === "measured" && !evidence && extracted &&
      !(extracted.unit && line.stock_unit && extracted.unit.trim().toLowerCase() === line.stock_unit.trim().toLowerCase() &&
        sameQuantity(extracted.quantity, line.invoiced_quantity)))
    out.push({ field: "evidence", message: "Anota el peso o medida de esta entrega" });
  if ((line.cost_clp ?? 0) !== line.amount_clp && !evidence)
    out.push({ field: "evidence", message: "El costo difiere del monto: anota el motivo" });
  if (line.save_mapping && !line.purchase_unit?.trim())
    out.push({ field: "purchase_unit", message: "Para recordar falta la unidad de compra" });
  if (syncEnabled && positive(line.received_quantity)) {
    if (!line.stock_action) out.push({ field: "stock_action", message: "Elige cómo entra al stock" });
    else if (line.stock_action !== "add" && !line.movement_id)
      out.push({ field: "movement_id", message: "Elige el movimiento o conteo" });
    else if (line.stock_action === "add" && !evidence)
      out.push({ field: "evidence", message: "Agrega una nota de recepción" });
    if (!line.received_at) out.push({ field: "received_at", message: "Indica cuándo llegó" });
    if (line.stock_revision === undefined) out.push({ field: "stock_revision", message: "Carga el stock actual del ingrediente" });
  }
  return out;
}

/** Deduplicated by field so the same note request appears once. */
export function uniqueIssues(issues: LineIssue[]): LineIssue[] {
  const seen = new Set<string>();
  return issues.filter((i) => (seen.has(i.field + i.message) ? false : (seen.add(i.field + i.message), true)));
}

// ---------- reconciliation ----------
export type Reconciliation = {
  linesNet: number;
  linesExempt: number;
  netGap: number;
  exemptGap: number;
  totalGap: number;
  balanced: boolean;
};

export function reconcile(header: InvoiceHeader, lines: LineDraft[]): Reconciliation {
  let linesNet = 0;
  let linesExempt = 0;
  for (const l of lines) {
    if (l.exempt) linesExempt += l.amount_clp;
    else linesNet += l.amount_clp;
  }
  const netGap = header.net_clp - (linesNet + (header.net_adjustment_clp ?? 0));
  const exemptGap = header.exempt_clp - (linesExempt + (header.exempt_adjustment_clp ?? 0));
  const totalGap = header.total_clp - (header.net_clp + header.iva_clp + header.exempt_clp);
  return { linesNet, linesExempt, netGap, exemptGap, totalGap, balanced: netGap === 0 && exemptGap === 0 && totalGap === 0 };
}

// ---------- payload ----------
export function buildInvoiceReview(revision: number, header: HeaderDraft, lines: LineDraft[]): InvoiceReview {
  const { verified: _v, ...cleanHeader } = header;
  void _v;
  return {
    expected_revision: revision,
    header: cleanHeader,
    lines: lines.map((l) => {
      const { conversionMode, verified, added, decision, ...rest } = l;
      void verified;
      void added;
      const out: ReviewLine = { ...rest, decision: decision ?? "confirm" };
      if (conversionMode === "measured") delete out.conversion;
      if (decision === "exclude") {
        // An excluded line carries only identity, amount and its reason.
        return {
          number: out.number,
          description: out.description,
          amount_clp: out.amount_clp,
          exempt: out.exempt,
          sku: out.sku,
          decision: "exclude",
          evidence: out.evidence,
          credit_line_number: out.credit_line_number,
        };
      }
      if (out.receipt_line_id) {
        // The server derives conversion, stock quantities, timing and movement from the receipt.
        for (const k of RECEIPT_DERIVED) delete out[k];
        out.delivery_confirmed = Boolean(l.delivery_confirmed);
        return stripEmpty(out);
      }
      delete out.billed_quantity;
      delete out.delivery_confirmed;
      if (!out.save_mapping) delete out.save_mapping;
      for (const k of Object.keys(out) as (keyof ReviewLine)[])
        if (out[k] === undefined || out[k] === "") delete out[k];
      // received_quantity "0" is meaningful; keep it even though it is falsy-looking.
      if (l.received_quantity === "0") out.received_quantity = "0";
      return out;
    }),
  };
}

const RECEIPT_DERIVED = [
  "conversion",
  "stock_action",
  "movement_id",
  "stock_revision",
  "distinct_receipt_movement_ids",
  "invoiced_quantity",
  "received_quantity",
  "received_at",
  "save_mapping",
  "mapping_revision",
] as const;

function stripEmpty(out: ReviewLine): ReviewLine {
  for (const k of Object.keys(out) as (keyof ReviewLine)[]) if (out[k] === undefined || out[k] === "") delete out[k];
  return out;
}

// ---------- receipt matching ----------
export const receiptMode = (lines: LineDraft[]) => lines.some((l) => Boolean(l.receipt_line_id));

/** Billed quantity/unit as the document reads them (exact decimal, normalized unit). */
export function billedMatchesDocument(
  line: Pick<LineDraft, "billed_quantity" | "purchase_unit">,
  extracted: NonNullable<InvoiceLine["extracted"]>,
): boolean {
  return sameQuantity(line.billed_quantity, extracted.quantity) && normalizeUnit(line.purchase_unit) === normalizeUnit(extracted.unit);
}

/**
 * Point an invoice line at one delivered item. Billed quantity defaults to what
 * the document reads (kept exactly as the supplier wrote it); no stock fields.
 */
export function linkLine(line: LineDraft, item: ReceiptLine, extracted: InvoiceLine["extracted"] | undefined): LineDraft {
  const next: LineDraft = {
    ...line,
    receipt_line_id: item.id,
    stock_item_id: item.stock_item_id,
    stock_unit: item.stock_unit,
    billed_quantity: line.billed_quantity || extracted?.quantity || "",
    purchase_unit: line.purchase_unit || extracted?.unit || "",
    delivery_confirmed: false,
    decision: line.decision ?? "confirm",
    conversionMode: "measured",
    save_mapping: false,
    invoiced_quantity: item.quantity,
    received_quantity: item.quantity,
  };
  for (const k of ["conversion", "stock_action", "movement_id", "stock_revision", "distinct_receipt_movement_ids", "received_at", "mapping_revision"] as const)
    delete next[k];
  return next;
}

export function unlinkLine(line: LineDraft): LineDraft {
  const next = { ...line };
  for (const k of ["receipt_line_id", "billed_quantity", "delivery_confirmed"] as const) delete next[k];
  return next;
}

/** Whether "Entrega completa" may be ticked, and why not. */
export function confirmability(line: Pick<LineDraft, "billed_quantity" | "purchase_unit">, received: ReceiptLine | undefined) {
  const comparison = compareDelivery(line.billed_quantity, line.purchase_unit, received?.quantity, received?.stock_unit);
  if (!received || !comparison) return { allowed: false, comparison, reason: "Falta lo facturado o lo recibido" };
  if (comparison.comparable && !comparison.equal)
    return { allowed: false, comparison, reason: "Lo facturado y lo recibido no coinciden" };
  return { allowed: true, comparison, reason: "" };
}

export const lineReceiptUnitCost = (line: Pick<LineDraft, "cost_clp" | "amount_clp">, received: ReceiptLine | undefined) =>
  receiptUnitCost(line.cost_clp ?? line.amount_clp, received?.quantity);

/** Lines whose saved version differs from the operator's unsaved draft (stale revision). */
export function differingLines(mine: LineDraft[], latest: Invoice): number[] {
  const theirs = new Map(draftsFromInvoice(latest).map((l) => [l.number, l]));
  const strip = (l: LineDraft | undefined) =>
    l && JSON.stringify(buildInvoiceReview(0, { verified: [] } as unknown as HeaderDraft, [l]).lines[0]);
  const numbers = new Set([...mine.map((l) => l.number), ...theirs.keys()]);
  return [...numbers].filter((n) => strip(mine.find((l) => l.number === n)) !== strip(theirs.get(n))).sort((a, b) => a - b);
}

/** Merge after a stale-revision conflict: per line, keep mine or take theirs. */
export function mergeAfterConflict(mine: LineDraft[], latest: Invoice, keepMine: Set<number>): LineDraft[] {
  const theirs = draftsFromInvoice(latest);
  const byNumber = new Map(theirs.map((l) => [l.number, l]));
  for (const l of mine) if (keepMine.has(l.number)) byNumber.set(l.number, l);
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

// ---------- approval ----------
export type LedgerRow = { number: number; description: string; text: string; tone: "add" | "link" | "none" };

export function approvalLedger(lines: LineDraft[], syncEnabled: boolean): LedgerRow[] {
  return lines
    .filter((l) => l.decision && l.decision !== "exclude")
    .map((l) => {
      const qty = `${l.received_quantity ?? "?"} ${l.stock_unit ?? ""}`.trim();
      if (l.receipt_line_id) {
        const cost = receiptUnitCost(l.cost_clp ?? l.amount_clp, l.received_quantity);
        return {
          number: l.number,
          description: l.description,
          text: l.delivery_confirmed
            ? `Costo de esta recepción${cost ? ` · $${cost.replace(".", ",")} / ${l.stock_unit ?? ""}` : ""} · no mueve stock`
            : "Entrega sin confirmar · bloquea aprobar",
          tone: "none" as const,
        };
      }
      if (!syncEnabled) return { number: l.number, description: l.description, text: `Registra costo · stock no se mueve`, tone: "none" as const };
      if (l.received_quantity === "0") return { number: l.number, description: l.description, text: "No llegó · stock no se mueve", tone: "none" as const };
      if (l.stock_action === "add") return { number: l.number, description: l.description, text: `Suma ${qty}`, tone: "add" as const };
      if (l.stock_action === "link_existing") return { number: l.number, description: l.description, text: `Vincula entrada existente · ${qty}`, tone: "link" as const };
      if (l.stock_action === "included_in_count") return { number: l.number, description: l.description, text: `Ya contada en conteo físico · ${qty}`, tone: "link" as const };
      return { number: l.number, description: l.description, text: "Falta decidir cómo entra al stock", tone: "none" as const };
    });
}

type StoredRequest = { request_id: string; fingerprint: string };
const key = (invoiceId: string) => `kp-approve:${invoiceId}`;

/** Approval request IDs survive reloads so an uncertain approve retries with the SAME id. */
export function approvalRequestId(
  invoiceId: string,
  fingerprint: string,
  storage: Pick<Storage, "getItem" | "setItem"> | null,
  generate: () => string,
): { request_id: string; reused: boolean } {
  try {
    const raw = storage?.getItem(key(invoiceId));
    if (raw) {
      const stored = JSON.parse(raw) as StoredRequest;
      if (stored.fingerprint === fingerprint) return { request_id: stored.request_id, reused: true };
    }
  } catch {}
  const request_id = generate();
  try {
    storage?.setItem(key(invoiceId), JSON.stringify({ request_id, fingerprint }));
  } catch {}
  return { request_id, reused: false };
}

export function forgetApprovalRequest(invoiceId: string, storage: Pick<Storage, "removeItem"> | null) {
  try {
    storage?.removeItem(key(invoiceId));
  } catch {}
}
