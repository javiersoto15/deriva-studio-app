"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { DOCUMENT_TYPES, errorMessage, stateChip } from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money, rut } from "../../../../src/kitchen-purchasing/format";
import type { Invoice, ReviewState, Settings } from "../../../../src/kitchen-purchasing/types";
import { InvoiceReview } from "./InvoiceReview";
import { Banner, Chip, Loading } from "./ui";

export const INVOICE_UPLOAD_LIMIT = 4 * 1024 * 1024;

const FILTERS: { id: ReviewState | "all"; label: string }[] = [
  { id: "all", label: "Todas" },
  { id: "needs_review", label: "Por revisar" },
  { id: "ready", label: "Listas" },
  { id: "approved_synced", label: "Aprobadas · stock" },
  { id: "approved_unsynced", label: "Aprobadas · sin stock" },
  { id: "credit_linked", label: "Notas de crédito" },
];

export function contentTypeFor(name: string): string | null {
  if (/\.xml$/i.test(name)) return "application/xml";
  if (/\.pdf$/i.test(name)) return "application/pdf";
  return null;
}

export function InvoicesView({
  api,
  settings,
  invoiceId,
  onOpen,
  onBack,
  onSettings,
}: {
  api: PurchasingAPI;
  settings: Settings;
  invoiceId?: string;
  onOpen: (id: string) => void;
  onBack: () => void;
  onSettings: (s: Settings) => void;
}) {
  if (invoiceId)
    return <InvoiceReview api={api} invoiceId={invoiceId} settings={settings} onBack={onBack} onSettings={onSettings} onOpen={onOpen} />;
  return <InvoiceInbox api={api} onOpen={onOpen} />;
}

function InvoiceInbox({ api, onOpen }: { api: PurchasingAPI; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState<ReviewState | "all">("all");
  const [supplier, setSupplier] = useState("");
  const [appliedSupplier, setAppliedSupplier] = useState("");
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [counts, setCounts] = useState<Partial<Record<ReviewState, string>>>({});
  const generation = useRef(0);
  const PAGE = 50;

  const load = useCallback(
    async (before?: string) => {
      const run = ++generation.current;
      setLoadError("");
      try {
        const { invoices: page } = await api.listInvoices({
          review_state: filter === "all" ? undefined : filter,
          supplier_rut: appliedSupplier || undefined,
          before,
          limit: PAGE,
        });
        if (run !== generation.current) return;
        setInvoices((prev) => (before && prev ? [...prev, ...page] : page));
        setHasMore(page.length === PAGE);
      } catch (e) {
        if (run !== generation.current) return;
        setLoadError(errorMessage(e));
        if (!before) setInvoices([]);
      }
    },
    [api, filter, appliedSupplier],
  );

  useEffect(() => {
    setInvoices(null);
    void load();
  }, [load]);

  // Actionable chip counts come from their own filtered requests (capped at 100).
  useEffect(() => {
    let live = true;
    for (const state of ["needs_review", "ready"] as const) {
      api
        .listInvoices({ review_state: state, supplier_rut: appliedSupplier || undefined, limit: 100 })
        .then(({ invoices: list }) => live && setCounts((c) => ({ ...c, [state]: list.length >= 100 ? "100+" : String(list.length) })))
        .catch(() => {});
    }
    return () => {
      live = false;
    };
  }, [api, appliedSupplier, invoices]);

  return (
    <div className="kp-inbox">
      <div className="kp-inbox-grid">
        <div className="kp-inbox-list">
          <div className="kp-filters" role="group" aria-label="Filtrar facturas">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="kp-filter"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
                {f.id !== "all" && counts[f.id as ReviewState] !== undefined && (
                  <span className="kp-count">{counts[f.id as ReviewState]}</span>
                )}
              </button>
            ))}
          </div>
          <form
            className="kp-supplier-filter"
            onSubmit={(e) => {
              e.preventDefault();
              setAppliedSupplier(supplier.trim());
            }}
          >
            <label htmlFor="kp-rut">RUT del proveedor</label>
            <div className="kp-row">
              <input id="kp-rut" className="kitchen-input" inputMode="text" placeholder="76.123.456-7" value={supplier} onChange={(e) => setSupplier(e.target.value)} />
              <button className="stock-button stock-button--outline">Filtrar</button>
              {appliedSupplier && (
                <button type="button" className="stock-text-button" onClick={() => { setSupplier(""); setAppliedSupplier(""); }}>
                  Quitar
                </button>
              )}
            </div>
          </form>
          {loadError && (
            <Banner tone="blocking" actions={<button className="stock-button stock-button--outline" onClick={() => void load()}>Reintentar</button>}>
              {loadError}
            </Banner>
          )}
          {invoices === null ? (
            <Loading label="Cargando facturas…" />
          ) : invoices.length === 0 && !loadError ? (
            <p className="kp-empty">
              {filter === "all" && !appliedSupplier ? "Aún no hay facturas. Sube la primera a la derecha." : "No hay facturas con este filtro."}
            </p>
          ) : (
            <ul className="kp-invoice-list" aria-label="Facturas">
              {invoices.map((inv) => (
                <li key={inv.id}>
                  <button type="button" className="kp-invoice-row" onClick={() => onOpen(inv.id)}>
                    <span className="kp-invoice-supplier">
                      <strong>{inv.header.supplier_name || "Proveedor sin leer"}</strong>
                      <span className="kp-muted kp-small">
                        {rut(inv.header.supplier_rut)} · {DOCUMENT_TYPES[inv.header.document_type] ?? "Documento"} {inv.header.folio ? `№ ${inv.header.folio}` : ""}
                      </span>
                    </span>
                    <span className="kp-small kp-muted">{dateLabel(inv.header.issue_date)}</span>
                    <span className="kp-money">{money(inv.header.total_clp)}</span>
                    <Chip chip={stateChip(inv)} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {hasMore && invoices && (
            <button className="stock-button stock-button--outline" onClick={() => void load(invoices[invoices.length - 1]?.id)}>
              Cargar más
            </button>
          )}
        </div>
        <UploadPanel api={api} onOpen={onOpen} />
      </div>
    </div>
  );
}

function UploadPanel({ api, onOpen }: { api: PurchasingAPI; onOpen: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<{ tone: "blocking" | "attention"; text: string; existing?: string } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);

  async function upload(file: File) {
    setResult(null);
    const type = contentTypeFor(file.name);
    if (!type) return setResult({ tone: "blocking", text: "Sube el XML (DTE) o un PDF de la factura." });
    if (file.size > INVOICE_UPLOAD_LIMIT)
      return setResult({ tone: "blocking", text: "El archivo supera 4 MB. Sube el XML o un PDF de una página." });
    setBusy(true);
    try {
      const invoice = await api.uploadInvoice(file, type);
      onOpen(invoice.id);
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.problem?.existing_invoice_id)
        setResult({ tone: "attention", text: errorMessage(e), existing: e.problem.existing_invoice_id });
      else if (e instanceof PurchasingRequestError && e.ambiguous)
        setResult({
          tone: "attention",
          text: "No sabemos si se cargó. Sube el mismo archivo otra vez: si ya estaba, te llevamos a esa factura.",
        });
      else setResult({ tone: "blocking", text: errorMessage(e) });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <aside className="kp-upload" aria-labelledby="kp-upload-title">
      <h2 id="kp-upload-title" className="kp-section-title">Subir factura</h2>
      <div
        className={`kp-dropzone ${drag ? "kp-dropzone--over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f && !busy) void upload(f);
        }}
      >
        <p>XML (DTE) o PDF de una página</p>
        <p className="kp-small kp-muted">Hasta 4 MB. El PDF se lee para prellenar; igual revisas cada línea.</p>
        <label className="stock-button kp-file-button">
          {busy ? "Leyendo factura…" : "Elegir archivo"}
          <input
            ref={input}
            type="file"
            accept=".xml,.pdf,application/xml,text/xml,application/pdf"
            className="stock-visually-hidden"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
        </label>
      </div>
      <p className="kp-small kp-muted">Subir no mueve stock. El stock solo cambia al aprobar, si el ajuste está activo.</p>
      {result && (
        <Banner
          tone={result.tone}
          actions={
            result.existing ? (
              <button className="stock-button stock-button--outline" onClick={() => onOpen(result.existing!)}>
                Abrir factura
              </button>
            ) : undefined
          }
        >
          {result.text}
        </Banner>
      )}
    </aside>
  );
}
