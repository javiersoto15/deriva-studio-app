"use client";
import { useEffect, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money, percent, quantity, rut, unitMoney } from "../../../../src/kitchen-purchasing/format";
import type { Ingredient, PurchasePrice } from "../../../../src/kitchen-purchasing/types";
import { IngredientPicker } from "./IngredientPicker";
import { Banner, Loading, Value } from "./ui";

export function PricesView({
  api,
  initialItem,
  onOpenInvoice,
}: {
  api: PurchasingAPI;
  initialItem?: string;
  onOpenInvoice?: (id: string) => void;
}) {
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  const [itemId, setItemId] = useState<string | undefined>(initialItem);
  const [prices, setPrices] = useState<PurchasePrice[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.ingredients().then(setIngredients).catch((e) => { setIngredients([]); setError(errorMessage(e)); });
  }, [api]);
  useEffect(() => {
    if (!itemId) return;
    let live = true;
    setPrices(null);
    setError("");
    api
      .purchasePrices(itemId)
      .then((r) => live && setPrices(r.prices))
      .catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [api, itemId]);
  const ingredient = ingredients?.find((i) => i.id === itemId);
  return (
    <div className="kp-prices">
      <h2 className="kp-section-title">Precios por ingrediente</h2>
      <p className="kp-small kp-muted">Compras aprobadas en orden. El cambio compara solo el mismo proveedor, producto, formato y base de costo.</p>
      {ingredients === null ? (
        <Loading />
      ) : (
        <div className="kp-narrow">
          <IngredientPicker id="kp-price-ing" ingredients={ingredients} value={itemId} onChange={(i) => setItemId(i.id)} />
        </div>
      )}
      {error && <Banner tone="blocking">{error}</Banner>}
      {itemId && prices === null && !error && <Loading label="Cargando precios…" />}
      {prices && prices.length === 0 && <p className="kp-empty">Aún no hay compras aprobadas de {ingredient?.name ?? "este ingrediente"}.</p>}
      {prices && prices.length > 0 && (
        <>
          <div className="kp-table-wrap">
            <table className="kp-table kp-price-table">
              <caption className="stock-visually-hidden">Precios de {ingredient?.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Fecha</th>
                  <th scope="col">Proveedor · formato</th>
                  <th scope="col" className="kp-num">Recibido / facturado</th>
                  <th scope="col" className="kp-num">Precio por {prices[0].stock_unit ?? "unidad"}</th>
                  <th scope="col" className="kp-num">Cambio</th>
                  <th scope="col" className="kp-num">No recibido</th>
                  <th scope="col"><span className="stock-visually-hidden">Factura</span></th>
                </tr>
              </thead>
              <tbody>
                {prices.map((p, i) => (
                  <tr key={`${p.invoice_id}-${p.line_number}-${i}`}>
                    <td>{dateLabel(p.issue_date)}{p.original_invoice_id ? <span className="kp-small kp-muted"> · nota de crédito</span> : null}</td>
                    <td>
                      {rut(p.supplier_rut)}
                      <span className="kp-small kp-muted"> · {[p.purchase_unit, p.pack].filter(Boolean).join(" · ") || "sin formato"} · {p.cost_basis === "gross_nonrecoverable" ? "bruto" : "neto"}</span>
                    </td>
                    <td className="kp-num">{quantity(p.received_quantity)} / {quantity(p.invoiced_quantity)}</td>
                    <td className="kp-num"><Value text={unitMoney(p.unit_cost_clp)} /></td>
                    <td className="kp-num">
                      {p.change_percent ? (
                        <span className={Number(p.change_percent) > 0 ? "kp-up" : "kp-down"}>
                          {Number(p.change_percent) > 0 ? "+" : ""}
                          {percent(p.change_percent)}
                        </span>
                      ) : (
                        <span className="kp-muted kp-small">sin comparable</span>
                      )}
                    </td>
                    <td className="kp-num">{p.unreceived_cost_clp && Number(p.unreceived_cost_clp) > 0 ? money(p.unreceived_cost_clp) : "—"}</td>
                    <td>
                      {p.invoice_id && onOpenInvoice && (
                        <button className="stock-text-button" onClick={() => onOpenInvoice(p.invoice_id!)}>Ver factura</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
