// Display helpers. Unknown is never zero: every formatter takes null/undefined
// and returns "sin dato" instead of inventing a value.
export const SIN_DATO = "sin dato";

const clp = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });

/** "$12.345" / "−$4.000" / "sin dato". Accepts integer or decimal strings. */
export function money(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return SIN_DATO;
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) return SIN_DATO;
  const rounded = Math.round(n);
  return (rounded < 0 ? "−$" : "$") + clp.format(Math.abs(rounded));
}

/** Unit cost may carry decimals ("1250.5"): keep up to 2. */
export function unitMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return SIN_DATO;
  const n = Number(value);
  if (!Number.isFinite(n)) return SIN_DATO;
  return (
    (n < 0 ? "−$" : "$") +
    new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(Math.abs(n))
  );
}

/** Backend decimal string → Chilean display with decimal comma. */
export function quantity(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return SIN_DATO;
  const n = Number(value);
  if (!Number.isFinite(n)) return value;
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 3 }).format(n);
}

/** "37,15 %" from a backend percentage string. */
export function percent(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return SIN_DATO;
  const n = Number(value);
  if (!Number.isFinite(n)) return SIN_DATO;
  return new Intl.NumberFormat("es-CL", { maximumFractionDigits: 2 }).format(n) + " %";
}

/**
 * Per-portion display only: below 1 kg / 1 l render g / ml. The canonical
 * stock unit is still what is sent and stored.
 */
export function portionQuantity(value: string | null | undefined, unit: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return SIN_DATO;
  const n = Number(value);
  const u = (unit ?? "").trim();
  if (!Number.isFinite(n)) return `${value} ${u}`.trim();
  const lower = u.toLowerCase();
  if ((lower === "kg" || lower === "l") && n > 0 && n < 1) {
    const small = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 }).format(n * 1000);
    return `${small} ${lower === "kg" ? "g" : "ml"}`;
  }
  return `${quantity(value)} ${u}`.trim();
}

const SANTIAGO = "America/Santiago";

export function dateLabel(iso: string | null | undefined): string {
  if (!iso) return SIN_DATO;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + "T12:00:00Z") : new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "short",
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(iso) ? "UTC" : SANTIAGO,
  })
    .format(d)
    .replace(".", "");
}

export function momentLabel(iso: string | null | undefined): string {
  if (!iso) return SIN_DATO;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-CL", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: SANTIAGO,
  })
    .format(d)
    .replace(".", "");
}

/** Today in Santiago as YYYY-MM-DD (service dates are Santiago calendar days). */
export function santiagoToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: SANTIAGO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

/** Display RUT as 76.123.456-7 without validating (backend normalizes). */
export function rut(value: string | null | undefined): string {
  if (!value) return SIN_DATO;
  const clean = value.replace(/[.\s]/g, "").toUpperCase();
  const m = clean.match(/^(\d+)-?([\dK])$/);
  if (!m) return value;
  return m[1].replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "-" + m[2];
}

/** Parses "2,4" or "2.4" into the backend decimal string "2.4"; null when invalid. */
export function parseDecimal(input: string): string | null {
  const t = input.trim().replace(/\s/g, "");
  if (!t) return null;
  const normalized = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)
    ? t.replace(/\./g, "").replace(",", ".")
    : t.replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;
  return normalized.replace(/^0+(?=\d)/, "");
}

/** Parses whole CLP input ("8.990", "$8990") to an integer; null when invalid. */
export function parseCLP(input: string): number | null {
  const t = input.trim().replace(/[$\s]/g, "").replace(/\./g, "");
  if (!/^-?\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}
