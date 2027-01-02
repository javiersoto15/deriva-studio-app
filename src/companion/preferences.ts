// The values are what the account stores and the team reads at the bar. Only
// the label changes with the language; the ones without a key read the same.
export const DRINKS = ["Cortado", "Flat white", "Americano", "Filtrado V60", "Latte", "Mate"];
export const MILKS = ["Entera", "Avena", "Almendra", "Sin leche"];

const KEYS: Record<string, string> = {
  "Filtrado V60": "filter",
  Entera: "whole",
  Avena: "oat",
  Almendra: "almond",
  "Sin leche": "none"
};

/** `t` reads the "preferences" messages. */
export function preferenceLabel(value: string, t: (key: string) => string): string {
  const key = KEYS[value];
  return key ? t(key) : value;
}
