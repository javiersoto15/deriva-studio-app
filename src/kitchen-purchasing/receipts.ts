// Kitchen receiving shared between Stock de cocina (records deliveries) and
// Compras (matches them to invoice lines). Pure functions only; the backend
// stays authoritative for every rule mirrored here.
import type { Receipt, ReceiptLine } from "./types";

// ---------- receipt progress ----------
export type ReceiptProgress = {
  total: number;
  /** Lines matched to an invoice: linked (draft) + costed (approved). */
  linked: number;
  costed: number;
  label: string;
  tone: "attention" | "ok" | "done";
};

/** "Por vincular" → "2 de 4 vinculadas" → "Vinculada" → "Costeada" (only when every line is costed). */
export function receiptProgress(receipt: Pick<Receipt, "lines">): ReceiptProgress {
  const total = receipt.lines.length;
  const costed = receipt.lines.filter((l) => l.status === "costed").length;
  const linked = costed + receipt.lines.filter((l) => l.status === "linked").length;
  if (total > 0 && costed === total) return { total, linked, costed, label: "Costeada", tone: "done" };
  if (linked === 0) return { total, linked, costed, label: "Por vincular", tone: "attention" };
  if (linked === total) return { total, linked, costed, label: "Vinculada", tone: "ok" };
  return { total, linked, costed, label: `${linked} de ${total} vinculadas`, tone: "attention" };
}

export const hasPendingLines = (r: Pick<Receipt, "lines">) => r.lines.some((l) => l.status === "pending");

// ---------- exact decimals ----------
function fraction(value: string | undefined | null): [bigint, bigint] | null {
  const m = (value ?? "").trim().match(/^(\d+)(?:\.(\d+))?$/);
  if (!m) return null;
  const frac = m[2] ?? "";
  return [BigInt(m[1] + frac), 10n ** BigInt(frac.length)];
}

/** Same normalization as the backend's kitchenstock.NormalizeName. */
export function normalizeUnit(value: string | undefined | null): string {
  return (value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** Mirrors backend receiptMeasure: only exact physical conversions are comparable. */
export function receiptMeasure(unit: string | undefined | null): { kind: string; scale: bigint } {
  const u = normalizeUnit(unit).replace(/\.$/, "");
  if (["un", "u", "und", "unidad", "unidades", "unid", "uds"].includes(u)) return { kind: "un", scale: 1n };
  if (["kg", "kilo", "kilos", "kgs", "kilogramo", "kilogramos"].includes(u)) return { kind: "g", scale: 1000n };
  if (["g", "gr", "grs", "gramo", "gramos"].includes(u)) return { kind: "g", scale: 1n };
  if (["l", "lt", "litro", "litros", "lts"].includes(u)) return { kind: "ml", scale: 1000n };
  if (["ml", "mililitro", "mililitros"].includes(u)) return { kind: "ml", scale: 1n };
  return { kind: u, scale: 1n };
}

export type DeliveryComparison =
  | { comparable: false }
  | { comparable: true; equal: true }
  /** difference is received − billed, expressed in the stock unit (negative = missing). */
  | { comparable: true; equal: false; difference: string };

/**
 * Billed (purchase unit) vs received (stock unit). Comparable measures must be
 * exactly equal before a delivery can be confirmed; a kg-billed, unit-counted
 * delivery is not comparable and needs explicit confirmation instead.
 */
export function compareDelivery(
  billedQuantity: string | undefined,
  billedUnit: string | undefined,
  receivedQuantity: string | undefined,
  stockUnit: string | undefined,
): DeliveryComparison | null {
  const b = fraction(billedQuantity);
  const r = fraction(receivedQuantity);
  if (!b || !r || !normalizeUnit(billedUnit) || !normalizeUnit(stockUnit)) return null;
  const bm = receiptMeasure(billedUnit);
  const sm = receiptMeasure(stockUnit);
  if (bm.kind !== sm.kind) return { comparable: false };
  // Compare billed×bScale with received×sScale over a common denominator.
  const left = b[0] * bm.scale * r[1];
  const right = r[0] * sm.scale * b[1];
  if (left === right) return { comparable: true, equal: true };
  // Difference in stock units: (right − left) / (sScale · b.den · r.den)
  const num = right - left;
  const den = sm.scale * b[1] * r[1];
  return { comparable: true, equal: false, difference: decimalString(num, den) };
}

function decimalString(num: bigint, den: bigint, places = 3): string {
  const neg = num < 0n;
  const abs = neg ? -num : num;
  const scale = 10n ** BigInt(places);
  const scaled = (abs * scale * 2n + den) / (2n * den); // round half up
  const whole = scaled / scale;
  const rest = (scaled % scale).toString().padStart(places, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${whole}${rest ? "." + rest : ""}`;
}

/** CLP per stock unit for THIS receipt only: line cost ÷ received quantity, 2 decimals. */
export function receiptUnitCost(costCLP: number | undefined, receivedQuantity: string | undefined): string | null {
  const q = fraction(receivedQuantity);
  if (costCLP === undefined || !Number.isSafeInteger(costCLP) || costCLP < 0 || !q || q[0] === 0n) return null;
  return decimalString(BigInt(costCLP) * q[1], q[0], 2);
}

// ---------- copy ----------
/** Backend problem codes for receiving and receipt-linked invoices. */
export const RECEIPT_ERROR_COPY: Record<string, string> = {
  duplicate_receipt_reference: "Esa guía ya se registró para este proveedor. Revisa el historial de recepciones.",
  stock_revision_changed: "Alguien cambió el stock de un artículo mientras recibías. Revisamos lo registrado de nuevo; confirma otra vez.",
  possible_existing_receipt: "Ya hay una entrada parecida de hoy. Elige si es esta misma entrega o es otra.",
  receipt_count_overlap: "Un conteo hecho después de que llegó ya incluye esta entrega. Márcala como incluida en ese conteo o corrige la hora de llegada.",
  physical_count_required: "Este ingrediente no tiene un conteo físico. Cuéntalo en Stock antes de sumar una recepción.",
  invalid_physical_count: "Ese conteo no sirve para esta entrega: es anterior a la llegada. Revisa la hora de llegada.",
  movement_already_linked: "Esa entrada ya pertenece a otra recepción. Revisamos lo registrado de nuevo.",
  receipt_movement_mismatch: "Esa entrada no coincide con lo que llegó (cantidad u hora). Elige otra opción.",
  stock_movement_not_found: "Esa entrada ya no existe. Revisamos lo registrado de nuevo.",
  receipt_link_required: "Esta factura ya estaba vinculada a una recepción. Vincula cada línea incluida; no se puede volver al flujo sin recepción.",
  receipt_supplier_mismatch: "La recepción es de otro proveedor (RUT distinto al de la factura).",
  receipt_line_required: "Cada línea incluida debe vincular un artículo distinto de la misma recepción.",
  receipt_line_already_linked: "Ese artículo de la recepción ya está vinculado a otra factura.",
  receipt_quantity_mismatch: "Lo facturado y lo que llegó no coinciden en la misma medida. Deja la entrega sin confirmar hasta resolverlo.",
  delivery_confirmation_required: "Falta confirmar la entrega completa de una línea vinculada.",
  billed_quantity_mismatch: "La cantidad facturada no coincide con el documento. Para cambiarla, marca la línea como modificada y anota el motivo.",
  billed_quantity_required: "Falta la cantidad y unidad facturadas de la línea.",
  receipt_item_mismatch: "El ingrediente o la unidad de la línea no coincide con el artículo recibido.",
  invalid_receipt_link: "Esta línea no puede vincularse así (nota de crédito, excluida o con datos de stock).",
  receipt_line_not_found: "Ese artículo de la recepción ya no existe. Recarga la recepción.",
  idempotency_mismatch: "Esta solicitud ya se usó con otros datos. Revisa la recepción y confirma otra vez.",
  movement_evidence_required: "Anota cómo sabes que ya estaba registrado.",
  invalid_receipt_line: "Revisa las cantidades: cada artículo una vez, con cantidad mayor que cero.",
  invalid_supplier_rut: "El RUT del proveedor no es válido.",
  receipt_not_found: "No encontramos esa recepción.",
};

export function receiptErrorCopy(code: string | undefined | null): string | null {
  return code ? (RECEIPT_ERROR_COPY[code] ?? null) : null;
}

/** Lines of a receipt keyed for quick lookup. */
export const receiptLineIndex = (receipts: Receipt[]): Map<string, { receipt: Receipt; line: ReceiptLine }> =>
  new Map(receipts.flatMap((r) => r.lines.map((line) => [line.id, { receipt: r, line }] as const)));
