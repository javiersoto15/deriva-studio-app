"use client";
import { useEffect, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money } from "../../../../src/kitchen-purchasing/format";
import { humanizeOption } from "../../../../src/kitchen-purchasing/options";
import type { MenuItemOption, Recipe, RecipeImpact } from "../../../../src/kitchen-purchasing/types";
import { COURSES } from "../../../../src/kitchen-purchasing/types";
import { Value } from "./ui";

/** Recipes have no display name: use the dish, or the dated ME course + option. */
export function recipeLabel(recipe: Pick<Recipe, "menu_item_id" | "executive_date" | "course" | "option">, menu: MenuItemOption[]): string {
  if (recipe.menu_item_id) return menu.find((m) => m.id === recipe.menu_item_id)?.name ?? recipe.menu_item_id;
  const course = COURSES.find((c) => c.id === recipe.course)?.label ?? recipe.course ?? "";
  return `Menú Ejecutivo ${dateLabel(recipe.executive_date)} · ${course} · ${humanizeOption(recipe.option ?? "")}`;
}

export function CostImpact({ api, invoiceId, approved }: { api: PurchasingAPI; invoiceId: string; approved: boolean }) {
  const [open, setOpen] = useState(false);
  const [impacts, setImpacts] = useState<RecipeImpact[] | null>(null);
  const [menu, setMenu] = useState<MenuItemOption[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let live = true;
    setError("");
    Promise.all([api.costImpact(invoiceId), api.menuItems().catch(() => [] as MenuItemOption[])])
      .then(([r, m]) => {
        if (!live) return;
        setImpacts(r.impacts);
        setMenu(m);
      })
      .catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [api, invoiceId, open, approved]);
  return (
    <details className="kp-card kp-impact" onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Impacto en recetas</summary>
      <p className="kp-small kp-muted">Costo de reposición por porción antes y después de esta factura. Estimación, no valor de inventario.</p>
      {error && <p className="kp-error">{error}</p>}
      {impacts === null && !error && open && <p className="kp-muted">Calculando…</p>}
      {impacts && impacts.length === 0 && <p className="kp-muted">Ninguna receta vigente usa estos ingredientes.</p>}
      {impacts && impacts.length > 0 && (
        <table className="kp-table">
          <thead>
            <tr>
              <th scope="col">Receta</th>
              <th scope="col" className="kp-num">Antes</th>
              <th scope="col" className="kp-num">Después</th>
              <th scope="col" className="kp-num">Cambio</th>
            </tr>
          </thead>
          <tbody>
            {impacts.map((i, n) => (
              <tr key={i.recipe?.id ?? n}>
                <td>
                  {i.recipe ? recipeLabel(i.recipe, menu) : "Receta"}
                  {(i.current?.missing_stock_item_ids?.length ?? 0) > 0 && (
                    <span className="kp-small kp-attention-text"> · faltan {i.current!.missing_stock_item_ids!.length} precios</span>
                  )}
                </td>
                <td className="kp-num"><Value text={money(i.previous?.portion_cost_clp)} /></td>
                <td className="kp-num"><Value text={money(i.current?.portion_cost_clp)} /></td>
                <td className="kp-num"><Value text={money(i.change_clp)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}
