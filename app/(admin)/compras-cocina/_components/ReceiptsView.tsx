"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { DOCUMENT_TYPES, errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money, quantity, rut } from "../../../../src/kitchen-purchasing/format";
import { hasPendingLines, receiptProgress } from "../../../../src/kitchen-purchasing/receipts";
import type { Ingredient, Invoice, Receipt } from "../../../../src/kitchen-purchasing/types";
import { sameSupplier } from "./ReceiptMatch";
import { Banner, Loading } from "./ui";

type Filter = "por_vincular" | "diferencia" | "vinculadas" | "todas";

const time = (iso: string) =>
  new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(
    new Date(iso),
  );
const STATUS: Record<string, string> = { pending: "Por vincular", linked: "Vinculada", costed: "Costeada" };

const isLinkedInvoice = (i: Invoice) => i.lines.some((l) => Boolean(l.review?.receipt_line_id));
/** Unapproved original purchase with no receipt link yet: it waits for kitchen's delivery. */
export const waitsForReceipt = (i: Invoice) => !i.approved_at && i.header.document_type !== "61" && !isLinkedInvoice(i);
/** Receipt-linked draft blocked by an unconfirmed delivery (discrepancies stay pending). */
export const linkedWithDifference = (i: Invoice) => !i.approved_at && isLinkedInvoice(i) && (i.lines_blocking ?? 0) > 0;

export function ReceiptsView({ api, onOpenInvoice }: { api: PurchasingAPI; onOpenInvoice: (id: string) => void }) {
  const [filter, setFilter] = useState<Filter>("por_vincular");
  const [receipts, setReceipts] = useState<Receipt[] | null>(null);
  const [more, setMore] = useState(false);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(
    async (before?: string) => {
      setError("");
      try {
        const page = await api.receipts(before);
        setReceipts((prev) => (before && prev ? [...prev, ...page.receipts] : page.receipts));
        setMore(page.receipts.length >= 50);
      } catch (e) {
        setError(errorMessage(e));
      }
    },
    [api],
  );

  useEffect(() => {
    void load();
    api.listInvoices({ limit: 50 }).then((r) => setInvoices(r.invoices)).catch(() => setInvoices([]));
    api.ingredients().then(setIngredients).catch(() => setIngredients([]));
  }, [api, load]);

  const name = (id: string) => ingredients.find((i) => i.id === id)?.name ?? "Ingrediente";
  const waiting = useMemo(() => invoices.filter(waitsForReceipt), [invoices]);
  const different = useMemo(() => invoices.filter(linkedWithDifference), [invoices]);
  const pendingReceipts = (receipts ?? []).filter(hasPendingLines);
  const doneReceipts = (receipts ?? []).filter((r) => !hasPendingLines(r));

  const FILTERS: { id: Filter; label: string }[] = [
    { id: "por_vincular", label: `Por vincular · ${pendingReceipts.length + waiting.length}` },
    { id: "diferencia", label: `Facturas con diferencia · ${different.length}` },
    { id: "vinculadas", label: "Vinculadas" },
    { id: "todas", label: "Todas" },
  ];

  const receiptRows = filter === "por_vincular" ? pendingReceipts : filter === "vinculadas" ? doneReceipts : filter === "todas" ? receipts ?? [] : [];
  const invoiceRows = filter === "por_vincular" ? waiting : filter === "diferencia" ? different : [];

  return (
    <div className="kp-receipts">
      <div className="kp-receipts-bar">
        <div className="kp-filters" role="group" aria-label="Filtrar recepciones">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className="kp-filter" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <p className="kp-small kp-muted">Cocina registra lo que llegó; aquí la cruzas con su factura. Nada se vincula solo.</p>
      </div>
      {error && (
        <Banner tone="blocking" actions={<button className="stock-button stock-button--outline" onClick={() => void load()}>Reintentar</button>}>
          {error}
        </Banner>
      )}
      {receipts === null && !error ? (
        <Loading label="Cargando recepciones…" />
      ) : (
        <ul className="kp-receipt-table" aria-label="Recepciones y facturas">
          <li className="kp-receipt-table-head" aria-hidden="true">
            <span>Documento</span>
            <span>Proveedor</span>
            <span>Fecha</span>
            <span>Líneas</span>
            <span>Estado</span>
            <span />
          </li>
          {receiptRows.map((r) => {
            const p = receiptProgress(r);
            const candidates = waiting.filter((i) => sameSupplier(r, i.header));
            const expanded = open === r.id;
            return (
              <li key={r.id} className="kp-receipt-tr">
                <span className="kp-receipt-doc">Recepción</span>
                <span className="kp-receipt-who">
                  <strong>{r.supplier_name}</strong>
                  <span className="stock-mono kp-small">
                    {r.reference ? `Guía ${r.reference}` : "Sin guía"}
                    {r.supplier_rut ? ` · ${rut(r.supplier_rut)}` : ""}
                  </span>
                </span>
                <span className="stock-mono kp-small">Llegó {time(r.received_at)}</span>
                <span className="kp-small">
                  {r.lines.length} {r.lines.length === 1 ? "artículo" : "artículos"}
                </span>
                <span className="kp-receipt-state">
                  <span className={`kp-chip kp-chip--${p.tone}`}>{p.label === "Por vincular" ? "Por vincular · falta factura" : p.label}</span>
                  {hasPendingLines(r) && (
                    <span className="kp-small kp-muted">
                      {candidates.length
                        ? `${candidates.length === 1 ? "Hay 1 factura" : `Hay ${candidates.length} facturas`} sin vincular de este proveedor`
                        : "Ninguna factura de este proveedor todavía"}
                    </span>
                  )}
                </span>
                <span className="kp-receipt-act">
                  <button type="button" className={`stock-button${candidates.length ? "" : " stock-button--outline"}`} aria-expanded={expanded} onClick={() => setOpen(expanded ? null : r.id)}>
                    {hasPendingLines(r) ? "Elegir factura" : "Ver detalle"}
                  </button>
                </span>
                {expanded && (
                  <div className="kp-receipt-detail">
                    <ul className="kp-receipt-items">
                      {r.lines.map((l) => (
                        <li key={l.id}>
                          <span>
                            {name(l.stock_item_id)} · {quantity(l.quantity)} {l.stock_unit}
                          </span>
                          <span className={`kp-chip kp-chip--${l.status === "pending" ? "attention" : l.status === "costed" ? "done" : "ok"}`}>{STATUS[l.status]}</span>
                        </li>
                      ))}
                    </ul>
                    {hasPendingLines(r) &&
                      (candidates.length ? (
                        <div className="kp-receipt-invoices">
                          <p className="kp-small">Abre la factura y vincula cada línea en “Recepción de cocina”:</p>
                          {candidates.map((i) => (
                            <button key={i.id} type="button" className="stock-text-button" onClick={() => onOpenInvoice(i.id)}>
                              {DOCUMENT_TYPES[i.header.document_type] ?? "Factura"} № {i.header.folio || "—"} · {dateLabel(i.header.issue_date)} · {money(i.header.total_clp)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="kp-small kp-muted">Cuando subas la factura de este proveedor, vincúlala desde la factura.</p>
                      ))}
                  </div>
                )}
              </li>
            );
          })}
          {invoiceRows.map((i) => (
            <li key={i.id} className="kp-receipt-tr">
              <span className="kp-receipt-doc">Factura</span>
              <span className="kp-receipt-who">
                <strong>{i.header.supplier_name || "Proveedor sin leer"}</strong>
                <span className="stock-mono kp-small">
                  {DOCUMENT_TYPES[i.header.document_type] ?? "Factura"} № {i.header.folio || "—"}
                </span>
              </span>
              <span className="stock-mono kp-small">Emitida {dateLabel(i.header.issue_date)}</span>
              <span className="kp-small">
                {i.lines.length} {i.lines.length === 1 ? "línea" : "líneas"}
              </span>
              <span className="kp-receipt-state">
                {linkedWithDifference(i) ? (
                  <>
                    <span className="kp-chip kp-chip--blocking">
                      {i.lines_blocking} {i.lines_blocking === 1 ? "entrega sin confirmar" : "entregas sin confirmar"}
                    </span>
                    <span className="kp-small kp-muted">Queda pendiente hasta resolverla con el proveedor</span>
                  </>
                ) : pendingReceipts.some((r) => sameSupplier(r, i.header)) ? (
                  <>
                    <span className="kp-chip kp-chip--attention">Por vincular</span>
                    <span className="kp-small kp-muted">Hay una recepción de este proveedor: ábrela y vincula cada línea</span>
                  </>
                ) : (
                  <>
                    <span className="kp-chip kp-chip--attention">Por vincular · falta recepción</span>
                    <span className="kp-small kp-muted">Espera que cocina registre lo que llegó</span>
                  </>
                )}
              </span>
              <span className="kp-receipt-act">
                <button type="button" className="stock-text-button" onClick={() => onOpenInvoice(i.id)}>
                  Abrir factura
                </button>
              </span>
            </li>
          ))}
          {receipts && receiptRows.length === 0 && invoiceRows.length === 0 && (
            <li className="kp-receipt-empty">
              {filter === "diferencia" ? "Ninguna factura vinculada tiene entregas sin confirmar." : "Nada por aquí."}
            </li>
          )}
        </ul>
      )}
      {more && receipts && (
        <button className="stock-text-button" onClick={() => void load(receipts[receipts.length - 1]?.id)}>
          Cargar recepciones anteriores
        </button>
      )}
    </div>
  );
}
