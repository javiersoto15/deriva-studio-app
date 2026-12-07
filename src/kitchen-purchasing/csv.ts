// Client-side preflight for the SumUp CSV. It never parses business values —
// it only counts records so the pilot gate can stop files whose readback
// would exceed the platform response limit.

/** Pilot gates measured on 2026-12-07 against backend f58bb297 (see handoff §16). */
export const SALES_PILOT_MAX_ROWS = 9_000;
export const SALES_PILOT_MAX_BYTES = 4 * 1024 * 1024;

/**
 * Counts CSV data records (header excluded), honouring RFC 4180 quoting:
 * newlines inside quoted fields do not end a record, "" is an escaped quote,
 * CRLF and LF both end records, and a trailing newline adds no record.
 * Blank lines are not counted.
 */
export function countCSVRecords(text: string): number {
  let records = 0;
  let inQuotes = false;
  let recordHasContent = false;
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (inQuotes) {
      if (ch === '"') {
        if (body[i + 1] === '"') i++;
        else inQuotes = false;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      recordHasContent = true;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && body[i + 1] === "\n") i++;
      if (recordHasContent) records++;
      recordHasContent = false;
    } else {
      recordHasContent = true;
    }
  }
  if (recordHasContent) records++;
  return Math.max(0, records - 1);
}

export type SalesPreflight =
  | { ok: true; rows: number; bytes: number }
  | { ok: false; reason: "empty" | "too_large" | "too_many_rows" | "not_csv"; rows: number; bytes: number; message: string };

const es = new Intl.NumberFormat("es-CL");

export function preflightSalesCSV(name: string, bytes: number, text: string | null): SalesPreflight {
  if (!/\.csv$/i.test(name))
    return { ok: false, reason: "not_csv", rows: 0, bytes, message: "Sube el archivo .csv tal como lo descarga SumUp." };
  if (bytes > SALES_PILOT_MAX_BYTES)
    return {
      ok: false,
      reason: "too_large",
      rows: 0,
      bytes,
      message: `El archivo pesa ${(bytes / 1048576).toFixed(1).replace(".", ",")} MB. Por ahora el límite es 4 MB; exporta por quincena.`,
    };
  const rows = text === null ? 0 : countCSVRecords(text);
  if (rows === 0) return { ok: false, reason: "empty", rows, bytes, message: "El archivo no tiene filas de venta." };
  if (rows > SALES_PILOT_MAX_ROWS)
    return {
      ok: false,
      reason: "too_many_rows",
      rows,
      bytes,
      message: `Este archivo tiene ${es.format(rows)} filas. Por ahora el límite es ${es.format(SALES_PILOT_MAX_ROWS)}; exporta por quincena.`,
    };
  return { ok: true, rows, bytes };
}
