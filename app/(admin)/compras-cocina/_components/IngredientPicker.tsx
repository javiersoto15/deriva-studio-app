"use client";
import { useMemo, useState } from "react";
import type { Ingredient } from "../../../../src/kitchen-purchasing/types";

const norm = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Searchable ingredient list from Stock de cocina. Units are the canonical stock unit. */
export function IngredientPicker({
  id,
  ingredients,
  value,
  onChange,
  label = "Ingrediente de stock",
}: {
  id: string;
  ingredients: Ingredient[];
  value?: string;
  onChange: (ingredient: Ingredient) => void;
  label?: string;
}) {
  const selected = ingredients.find((i) => i.id === value);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(!selected);
  const matches = useMemo(() => {
    const q = norm(query);
    return ingredients.filter((i) => !q || norm(i.name).includes(q)).slice(0, 30);
  }, [ingredients, query]);
  return (
    <div className="kp-picker">
      <label htmlFor={id}>{label}</label>
      {selected && !open ? (
        <div className="kp-picked">
          <span>
            <strong>{selected.name}</strong>
            <span className="kp-muted kp-small"> · stock en {selected.unit ?? "sin unidad"}</span>
          </span>
          <button type="button" className="stock-text-button" onClick={() => setOpen(true)}>
            Cambiar
          </button>
        </div>
      ) : (
        <>
          <input
            id={id}
            className="kitchen-input"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            autoComplete="off"
            placeholder="Buscar ingrediente…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <ul id={`${id}-list`} role="listbox" className="kp-picker-list" aria-label="Ingredientes">
            {matches.length === 0 && <li className="kp-muted kp-small">Sin coincidencias. Créalo primero en Stock de cocina.</li>}
            {matches.map((i) => (
              <li key={i.id} role="option" aria-selected={i.id === value}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(i);
                    setOpen(false);
                    setQuery("");
                  }}
                  disabled={!i.unit}
                >
                  {i.name}
                  <span className="kp-muted kp-small"> · {i.unit ?? "sin unidad de stock"}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
