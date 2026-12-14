"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { money, quantity, rut } from "../../../../src/kitchen-purchasing/format";
import {
  confirmability,
  lineReceiptUnitCost,
  linkLine,
  receiptMode,
  unlinkLine,
  type HeaderDraft,
  type LineDraft,
} from "../../../../src/kitchen-purchasing/invoice";
import { hasPendingLines, normalizeUnit, receiptProgress } from "../../../../src/kitchen-purchasing/receipts";
import type { Ingredient, Invoice, Receipt } from "../../../../src/kitchen-purchasing/types";
import { Banner, Loading, Sheet } from "./ui";

const MAX_LOOKUP_PAGES = 10;
const time = (iso: string) =>
  new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(
    new Date(iso),
  );
const cleanRut = (v?: string) => (v ?? "").replace(/[^0-9kK]/g, "").toUpperCase();
const unitMoney2 = (v: string) => "$" + new Intl.NumberFormat("es-CL", { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(Number(v));

/** Same supplier: RUT when both have one, otherwise the normalized name. */
export function sameSupplier(receipt: Pick<Receipt, "supplier_name" | "supplier_rut">, header: Pick<HeaderDraft, "supplier_name" | "supplier_rut">) {
  const a = cleanRut(receipt.supplier_rut);
  const b = cleanRut(header.supplier_rut);
  if (a && b) return a === b;
  return normalizeUnit(receipt.supplier_name) === normalizeUnit(header.supplier_name);
}

export function ReceiptMatch({
  api,
  invoice,
  header,
  lines,
  ingredients,
  readOnly,
  onLines,
}: {
  api: PurchasingAPI;
  invoice: Invoice;
  header: HeaderDraft;
  lines: LineDraft[];
  ingredients: Ingredient[];
  readOnly: boolean;
  onLines: (update: (lines: LineDraft[]) => LineDraft[]) => void;
}) {
  const [receipt, setReceipt] = useState<Receipt | null | undefined>(undefined);
  const [lookupError, setLookupError] = useState("");
  const [picking, setPicking] = useState(false);
  const linkedIds = useMemo(() => new Set(lines.map((l) => l.receipt_line_id).filter(Boolean) as string[]), [lines]);
  /** Receipt lines this invoice already holds in its saved review (status "linked" to us). */
  const savedIds = useMemo(
    () => new Set(invoice.lines.map((l) => l.review?.receipt_line_id).filter(Boolean) as string[]),
    [invoice],
  );
  const name = (id?: string) => ingredients.find((i) => i.id === id)?.name ?? "Ingrediente";

  // Find the delivery that holds the saved links (the invoice only carries line ids).
  const resolve = useCallback(async () => {
    const wanted = [...savedIds];
    if (!wanted.length) return setReceipt(null);
    setLookupError("");
    try {
      let before: string | undefined;
      for (let page = 0; page < MAX_LOOKUP_PAGES; page++) {
        const { receipts } = await api.receipts(before);
        const hit = receipts.find((r) => r.lines.some((l) => wanted.includes(l.id)));
        if (hit) return setReceipt(hit);
        if (receipts.length < 50) break;
        before = receipts[receipts.length - 1].id;
      }
      setReceipt(null);
      setLookupError("No encontramos la recepción vinculada en las últimas 500. Los vínculos guardados se conservan.");
    } catch (e) {
      setReceipt(null);
      setLookupError(errorMessage(e));
    }
  }, [api, savedIds]);

  useEffect(() => {
    void resolve();
  }, [resolve]);

  if (receipt === undefined) return <Loading label="Buscando la recepción vinculada…" />;

  const active = lines.filter((l) => l.decision !== "exclude");
  const confirmed = active.filter((l) => l.receipt_line_id && l.delivery_confirmed).length;
  const unconfirmed = active.filter((l) => l.receipt_line_id && !l.delivery_confirmed).length;
  const matched = receiptMode(lines);

  function choose(next: Receipt) {
    setPicking(false);
    if (receipt && next.id !== receipt.id) onLines((ls) => ls.map(unlinkLine));
    setReceipt(next);
  }

  return (
    <section className="kp-card kp-receipt-match" aria-labelledby="kp-receipt-title">
      <div className="kp-receipt-head">
        <div>
          <h3 id="kp-receipt-title" className="kp-section-title">
            Recepción de cocina
          </h3>
          {receipt ? (
            <p className="kp-small kp-muted">
              {receipt.supplier_name}
              {receipt.reference ? ` · guía ${receipt.reference}` : ""} · llegó {time(receipt.received_at)} · {receipt.lines.length} artículos
            </p>
          ) : (
            <p className="kp-small kp-muted">
              Si cocina registró lo que llegó, vincula cada línea con lo recibido. El costo usa lo que llegó; el stock ya lo sumó cocina.
            </p>
          )}
        </div>
        <div className="kp-receipt-actions">
          {matched && (
            <span className={`kp-chip kp-chip--${unconfirmed ? "attention" : "ok"}`}>
              {confirmed} de {active.length} confirmadas{unconfirmed ? ` · ${unconfirmed} ${unconfirmed === 1 ? "bloquea" : "bloquean"}` : ""}
            </span>
          )}
          {!readOnly && (
            <button type="button" className={`stock-button${receipt ? " stock-button--outline" : ""}`} onClick={() => setPicking(true)}>
              {receipt ? "Cambiar recepción" : "Vincular con una recepción"}
            </button>
          )}
        </div>
      </div>
      {lookupError && <Banner tone="attention">{lookupError}</Banner>}

      {receipt && (
        <ol className="kp-match" aria-label="Facturado frente a lo que llegó">
          <li className="kp-match-head" aria-hidden="true">
            <span />
            <span>Factura · facturado</span>
            <span>Cocina · llegó</span>
            <span>Costo para esta recepción</span>
          </li>
          {lines.map((l) => {
            const item = receipt.lines.find((x) => x.id === l.receipt_line_id);
            const extracted = invoice.lines.find((x) => x.number === l.number)?.extracted;
            const billedQty = l.receipt_line_id ? l.billed_quantity : extracted?.quantity;
            const billedUnit = l.receipt_line_id ? l.purchase_unit : extracted?.unit;
            const check = item ? confirmability(l, item) : null;
            const cost = item ? lineReceiptUnitCost(l, item) : null;
            const blocked = Boolean(item && check && !check.allowed && check.comparison && check.comparison.comparable);
            const diff = check?.comparison && check.comparison.comparable && !check.comparison.equal ? check.comparison.difference : null;
            return (
              <li key={l.number} className={`kp-match-row${blocked ? " kp-match-row--blocking" : ""}`}>
                <span className="kp-match-num stock-mono">{l.number}</span>
                <span className="kp-match-cell">
                  <strong>{l.description || "Línea sin descripción"}</strong>
                  {l.decision === "exclude" ? (
                    <span className="kp-small kp-muted">Excluida · no se vincula</span>
                  ) : (
                    <>
                      <span className="kp-match-qty">
                        {billedQty ? `${quantity(billedQty)} ${billedUnit ?? ""}`.trim() : "Sin cantidad"}
                      </span>
                      <span className="kp-small kp-muted">{money(l.cost_clp ?? l.amount_clp)} neto</span>
                    </>
                  )}
                </span>
                <span className="kp-match-cell">
                  {l.decision === "exclude" ? null : (
                    <>
                      <label className="stock-visually-hidden" htmlFor={`kp-arrived-${l.number}`}>
                        Qué llegó para la línea {l.number}
                      </label>
                      <select
                        id={`kp-arrived-${l.number}`}
                        className="kitchen-input"
                        disabled={readOnly}
                        value={l.receipt_line_id ?? ""}
                        onChange={(e) => {
                          const id = e.target.value;
                          const picked = receipt.lines.find((x) => x.id === id);
                          onLines((ls) =>
                            ls.map((x) => (x.number !== l.number ? x : picked ? linkLine(unlinkLine(x), picked, extracted) : unlinkLine(x))),
                          );
                        }}
                      >
                        <option value="">— Elegir qué llegó —</option>
                        {receipt.lines.map((x) => {
                          const usedHere = linkedIds.has(x.id) && x.id !== l.receipt_line_id;
                          const elsewhere = x.status !== "pending" && !savedIds.has(x.id);
                          return (
                            <option key={x.id} value={x.id} disabled={usedHere || elsewhere}>
                              {name(x.stock_item_id)} · {quantity(x.quantity)} {x.stock_unit}
                              {usedHere ? " · en otra línea" : elsewhere ? " · vinculado a otra factura" : ""}
                            </option>
                          );
                        })}
                      </select>
                      {item && (
                        <span className="kp-match-qty">
                          {quantity(item.quantity)} {item.stock_unit}
                        </span>
                      )}
                    </>
                  )}
                </span>
                <span className="kp-match-cell kp-match-state">
                  {item && check && (
                    <>
                      {blocked ? (
                        <>
                          <span className="kp-chip kp-chip--blocking">
                            Diferencia · {diff && diff.startsWith("-") ? `faltan ${quantity(diff.slice(1))}` : `sobran ${quantity(diff ?? "")}`} {item.stock_unit}
                          </span>
                          <label className="kp-check">
                            <input type="checkbox" disabled checked={false} readOnly />
                            Entrega completa
                          </label>
                          <span className="kp-small kp-blocking-text">
                            Queda vinculada pero sin confirmar: bloquea aprobar la factura hasta resolverla con el proveedor.
                          </span>
                        </>
                      ) : (
                        <>
                          {check.comparison && !check.comparison.comparable && (
                            <span className="kp-small kp-attention-text">
                              <strong>Unidades distintas:</strong> la factura cobra {billedUnit} y cocina contó {item.stock_unit}.
                            </span>
                          )}
                          <label className="kp-check">
                            <input
                              type="checkbox"
                              disabled={readOnly || !check.allowed}
                              checked={Boolean(l.delivery_confirmed)}
                              onChange={(e) =>
                                onLines((ls) => ls.map((x) => (x.number === l.number ? { ...x, delivery_confirmed: e.target.checked } : x)))
                              }
                            />
                            {check.comparison && !check.comparison.comparable ? (
                              <span>
                                Confirmo que {quantity(item.quantity)} {item.stock_unit} son la entrega completa de {quantity(l.billed_quantity)} {l.purchase_unit} facturados.
                              </span>
                            ) : (
                              "Entrega completa"
                            )}
                          </label>
                          {cost && (
                            <span className={`kp-match-cost${l.delivery_confirmed ? "" : " kp-match-cost--preview"}`}>
                              <span className="kp-small kp-muted">
                                {money(l.cost_clp ?? l.amount_clp)} ÷ {quantity(item.quantity)} {item.stock_unit}
                              </span>
                              <strong>
                                {unitMoney2(cost)} / {item.stock_unit}
                              </strong>
                              <span className="kp-small kp-muted">Solo para esta recepción. No cambia la conversión del proveedor.</span>
                            </span>
                          )}
                        </>
                      )}
                    </>
                  )}
                  {!item && l.decision !== "exclude" && <span className="kp-small kp-muted">Elige el artículo que llegó.</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {matched && <p className="kp-small">Ni vincular ni aprobar esta factura modifica el stock.</p>}

      {picking && <ReceiptPicker api={api} header={header} current={receipt?.id} onClose={() => setPicking(false)} onPick={choose} />}
    </section>
  );
}

function ReceiptPicker({
  api,
  header,
  current,
  onClose,
  onPick,
}: {
  api: PurchasingAPI;
  header: HeaderDraft;
  current?: string;
  onClose: () => void;
  onPick: (r: Receipt) => void;
}) {
  const [pages, setPages] = useState<Receipt[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);

  // Paginate first, then filter the loaded page: nothing is matched automatically.
  const load = useCallback(
    async (before?: string) => {
      setBusy(true);
      setError("");
      try {
        const { receipts } = await api.receipts(before);
        setPages((p) => (before ? [...p, ...receipts] : receipts));
        setMore(receipts.length >= 50);
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [api],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const open = pages.filter((r) => hasPendingLines(r) || r.id === current);
  const mine = open.filter((r) => sameSupplier(r, header));
  const others = open.filter((r) => !sameSupplier(r, header));
  const rutConflict = (r: Receipt) => Boolean(cleanRut(r.supplier_rut) && cleanRut(header.supplier_rut) && cleanRut(r.supplier_rut) !== cleanRut(header.supplier_rut));

  const row = (r: Receipt) => {
    const p = receiptProgress(r);
    const conflict = rutConflict(r);
    return (
      <li key={r.id}>
        <button type="button" className="kp-receipt-option" disabled={conflict} onClick={() => onPick(r)}>
          <span>
            <strong>{r.supplier_name}</strong>
            <span className="kp-small kp-muted">
              {r.reference ? `Guía ${r.reference}` : "Sin guía"}
              {r.supplier_rut ? ` · ${rut(r.supplier_rut)}` : ""} · llegó {time(r.received_at)} · {r.lines.length} artículos
            </span>
            {conflict && <span className="kp-small kp-blocking-text">RUT distinto al de la factura</span>}
          </span>
          <span className={`kp-chip kp-chip--${p.tone}`}>{p.label}</span>
        </button>
      </li>
    );
  };

  return (
    <Sheet title="Elegir recepción" onClose={onClose} wide>
      <p className="kp-small kp-muted">
        Recepciones con artículos por vincular. Elige la que corresponde a esta factura; luego vincula cada línea a mano.
      </p>
      {error && <Banner tone="blocking">{error}</Banner>}
      {mine.length > 0 && (
        <>
          <h4 className="kp-section-title">Mismo proveedor</h4>
          <ul className="kp-receipt-options">{mine.map(row)}</ul>
        </>
      )}
      {others.length > 0 && (
        <>
          <h4 className="kp-section-title">Otros proveedores</h4>
          <ul className="kp-receipt-options">{others.map(row)}</ul>
        </>
      )}
      {!busy && open.length === 0 && !error && <p className="kp-small">No hay recepciones por vincular en esta página.</p>}
      {busy ? (
        <Loading label="Cargando recepciones…" />
      ) : (
        more && (
          <button className="stock-text-button" onClick={() => void load(pages[pages.length - 1]?.id)}>
            Cargar recepciones anteriores
          </button>
        )
      )}
    </Sheet>
  );
}
