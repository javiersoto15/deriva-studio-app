import type { Location, SalonItem } from "../../src/salon-stock/types";

export const item = (id: string, location: Location, name: string, quantity: string | null, revision = 2): SalonItem => ({
  id,
  name,
  location,
  category: "bebidas",
  category_label: "Bebidas",
  category_is_inferred: false,
  quantity,
  unit: "unidades",
  package_note: "",
  source_markers: [],
  source_notes: [],
  source_line: "",
  source_row_id: "t",
  source_section: "BEBIDAS",
  observation: { observed_at: null, date: null, period: null, precision: "unknown", source: null },
  revision,
  updated_at: "2026-12-15T18:00:00Z",
});

/** In-memory storage; `map` lets a test tamper with what was saved. */
export function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    storage: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    },
  };
}
