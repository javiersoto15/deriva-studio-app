"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import {
  DOCUMENT_TYPES,
  EXTRACTION_WARNINGS,
  HEADER_UNCERTAIN,
  errorMessage,
  stateChip,
} from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money, parseCLP, quantity, rut } from "../../../../src/kitchen-purchasing/format";
import {
  addedLine,
  buildInvoiceReview,
  differingLines,
  draftsFromInvoice,
  headerDraft,
  lineIssues,
  mergeAfterConflict,
  receiptMode,
  reconcile,
  uniqueIssues,
  type HeaderDraft,
  type LineDraft,
} from "../../../../src/kitchen-purchasing/invoice";
import type { Ingredient, Invoice, Settings } from "../../../../src/kitchen-purchasing/types";
import { ApprovalSheet } from "./ApprovalSheet";
import { CostImpact } from "./CostImpact";
import { LineEditor } from "./LineEditor";
import { OriginalPane } from "./OriginalPane";
import { ReceiptMatch } from "./ReceiptMatch";
import { Banner, Chip, Field, GatedButton, Loading, Sheet, sessionStore } from "./ui";

type Stored = { revision: number; header: HeaderDraft; lines: LineDraft[] };
const draftKey = (id: string) => `kp-invoice-draft:${id}`;

export function InvoiceReview({
  api,
  invoiceId,
  settings,
  onBack,
  onSettings,
  onOpen,
}: {
  api: PurchasingAPI;
  invoiceId: string;
  settings: Settings;
  onBack: () => void;
  onSettings: (s: Settings) => void;
  onOpen: (id: string) => void;
}) {
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loadError, setLoadError] = useState("");
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [header, setHeader] = useState<HeaderDraft | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [editing, setEditing] = useState<{ number: number; field?: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "attention" | "blocking"; text: string } | null>(null);
  const [conflict, setConflict] = useState<{ latest: Invoice; numbers: number[]; keepMine: Set<number> } | null>(null);
  const [approving, setApproving] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [dirty, setDirty] = useState(false);

  const adopt = useCallback((inv: Invoice, preferStored = false) => {
    setInvoice(inv);
    let stored: Stored | null = null;
    if (preferStored) {
      try {
        const raw = sessionStore()?.getItem(draftKey(inv.id));
        stored = raw ? (JSON.parse(raw) as Stored) : null;
      } catch {}
    }
    if (stored && stored.revision === inv.revision && !inv.approved_at) {
      setHeader(stored.header);
      setLines(stored.lines);
      setDirty(true);
    } else {
      setHeader(headerDraft(inv));
      setLines(draftsFromInvoice(inv));
      setDirty(false);
      try {
        sessionStore()?.removeItem(draftKey(inv.id));
      } catch {}
    }
  }, []);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const inv = await api.getInvoice(invoiceId);
      adopt(inv, true);
    } catch (e) {
      setLoadError(errorMessage(e));
    }
  }, [api, invoiceId, adopt]);

  useEffect(() => {
    void load();
    api.ingredients().then(setIngredients).catch(() => setIngredients([]));
  }, [api, load]);

  // Keep the unsaved review across reloads (same revision only).
  useEffect(() => {
    if (!invoice || !header || !dirty) return;
    try {
      sessionStore()?.setItem(draftKey(invoice.id), JSON.stringify({ revision: invoice.revision, header, lines } satisfies Stored));
    } catch {}
  }, [invoice, header, lines, dirty]);

  const approved = Boolean(invoice?.approved_at);
  const sync = settings.stock_sync_enabled;
  const matching = receiptMode(lines);
  const savedMatching = Boolean(invoice?.lines.some((l) => l.review?.receipt_line_id));
  const issuesByLine = useMemo(
    () =>
      new Map(
        lines.map((l) => [
          l.number,
          uniqueIssues(lineIssues(l, invoice?.lines.find((x) => x.number === l.number)?.extracted, sync, matching)),
        ]),
      ),
    [lines, invoice, sync, matching],
  );
  const pendingLines = [...issuesByLine.values()].filter((i) => i.length).length;
  const rec = header ? reconcile(header, lines) : null;
  const warnings = invoice?.extraction_warnings ?? [];
  const uncertainHeader = new Set(
    Object.entries(HEADER_UNCERTAIN)
      .filter(([, code]) => warnings.includes(code))
      .map(([field]) => field)
      .filter((f) => !header?.verified.includes(f)),
  );

  if (loadError)
    return (
      <div>
        <button className="stock-text-button" onClick={onBack}>← Facturas</button>
        <Banner tone="blocking" actions={<button className="stock-button stock-button--outline" onClick={() => void load()}>Reintentar</button>}>
          {loadError}
        </Banner>
      </div>
    );
  if (!invoice || !header || !rec) return <Loading label="Abriendo factura…" />;

  const saveReason =
    approved
      ? "ya aprobada"
      : pendingLines > 0
        ? `faltan ${pendingLines} ${pendingLines === 1 ? "línea" : "líneas"}`
        : uncertainHeader.size > 0
          ? "verifica los datos dudosos del encabezado"
          : !rec.balanced
            ? "los montos no cuadran"
            : !dirty
              ? "sin cambios"
              : undefined;
  const approveReason = approved
    ? undefined
    : dirty
      ? "guarda la revisión primero"
      : invoice.review_state !== "ready"
        ? invoice.lines_blocking
          ? savedMatching
            ? `${invoice.lines_blocking} ${invoice.lines_blocking === 1 ? "entrega sin confirmar" : "entregas sin confirmar"}`
            : `faltan ${invoice.lines_blocking} ${invoice.lines_blocking === 1 ? "línea" : "líneas"}`
          : "revisión incompleta"
        : undefined;

  function updateHeader(patch: Partial<HeaderDraft>, verifiedField?: string) {
    setHeader((h) => (h ? { ...h, ...patch, verified: verifiedField ? [...h.verified, verifiedField] : h.verified } : h));
    setDirty(true);
  }

  async function save() {
    if (!invoice || !header) return;
    setSaving(true);
    setNotice(null);
    try {
      const saved = await api.reviewInvoice(invoice.id, buildInvoiceReview(invoice.revision, header, lines));
      adopt(saved);
      setNotice({ tone: "ok", text: saved.review_state === "ready" ? "Revisión guardada. Lista para aprobar." : "Revisión guardada." });
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.code === "invoice_revision" && e.problem?.latest) {
        const latest = e.problem.latest;
        const numbers = differingLines(lines, latest);
        setConflict({ latest, numbers, keepMine: new Set(numbers) });
      } else if (e instanceof PurchasingRequestError && e.ambiguous) {
        setNotice({ tone: "attention", text: "No sabemos si se guardó. Recargamos la factura para comprobarlo; tu borrador sigue aquí." });
        try {
          const fresh = await api.getInvoice(invoice.id);
          if (fresh.revision !== invoice.revision) {
            const numbers = differingLines(lines, fresh);
            if (numbers.length) setConflict({ latest: fresh, numbers, keepMine: new Set(numbers) });
            else {
              adopt(fresh);
              setNotice({ tone: "ok", text: "Sí se guardó." });
            }
          }
        } catch {}
      } else {
        setNotice({ tone: "blocking", text: errorMessage(e) });
        const n = e instanceof PurchasingRequestError ? e.problem?.line_number : undefined;
        if (n) setEditing({ number: n, field: e instanceof PurchasingRequestError ? e.problem?.field : undefined });
      }
    } finally {
      setSaving(false);
    }
  }

  function resolveConflict() {
    if (!conflict || !header) return;
    const merged = mergeAfterConflict(lines, conflict.latest, conflict.keepMine);
    setInvoice(conflict.latest);
    setLines(merged);
    setHeader({ ...header });
    setDirty(true);
    setConflict(null);
    setNotice({ tone: "attention", text: `Combinado sobre la versión ${conflict.latest.revision}. Revisa y guarda otra vez.` });
  }

  const editingLine = editing ? lines.find((l) => l.number === editing.number) : undefined;
  const sourceFor = (n: number) => invoice.lines.find((l) => l.number === n);

  return (
    <div className="kp-review">
      <div className="kp-review-top">
        <button className="stock-text-button" onClick={onBack}>← Facturas</button>
        <button className="stock-text-button kp-original-link" onClick={() => setShowOriginal(true)}>
          Ver original
        </button>
      </div>
      <div className="kp-review-head">
        <div>
          <h2 className="kp-review-title">{header.supplier_name || "Proveedor sin leer"}</h2>
          <p className="kp-muted kp-small">
            {rut(header.supplier_rut)} · {DOCUMENT_TYPES[header.document_type] ?? "Documento"} № {header.folio || "—"} · {dateLabel(header.issue_date)} ·{" "}
            {invoice.kind === "pdf" ? `PDF${invoice.extraction_method ? " · " + (invoice.extraction_method === "ocr" ? "OCR" : invoice.extraction_method === "mixed" ? "texto + OCR" : "texto") : ""}` : "XML"}
          </p>
        </div>
        <Chip chip={stateChip(invoice)} />
      </div>

      {invoice.kind === "pdf" && warnings.length > 0 && (
        <Banner tone="attention" title={invoice.extraction_status === "extracted" ? "Lectura del PDF" : "Lectura parcial del PDF"}>
          <ul className="kp-warnings">
            {warnings
              .filter((w) => EXTRACTION_WARNINGS[w])
              .map((w) => (
                <li key={w}>{EXTRACTION_WARNINGS[w]}</li>
              ))}
            {uncertainHeader.size > 0 && <li>Verifica los datos del encabezado marcados “¿dudoso?”.</li>}
          </ul>
        </Banner>
      )}
      {conflict && (
        <Banner tone="blocking" title="Alguien guardó esta factura mientras revisabas" role="alert">
          {conflict.numbers.length === 0 ? (
            <p>Lo guardado coincide con tu borrador.</p>
          ) : (
            <>
              <p>Estas líneas difieren. Elige cuál conservar en cada una:</p>
              <ul className="kp-conflict">
                {conflict.numbers.map((n) => (
                  <li key={n}>
                    <span>Línea {n} · {lines.find((l) => l.number === n)?.description ?? sourceFor(n)?.extracted?.description ?? ""}</span>
                    <label className="kp-check">
                      <input type="radio" name={`cf-${n}`} checked={conflict.keepMine.has(n)} onChange={() => setConflict({ ...conflict, keepMine: new Set([...conflict.keepMine, n]) })} />
                      Mi versión
                    </label>
                    <label className="kp-check">
                      <input
                        type="radio"
                        name={`cf-${n}`}
                        checked={!conflict.keepMine.has(n)}
                        onChange={() => setConflict({ ...conflict, keepMine: new Set([...conflict.keepMine].filter((x) => x !== n)) })}
                      />
                      La guardada
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="kp-row">
            <button className="stock-button" onClick={resolveConflict}>Usar esta combinación</button>
            <button className="stock-text-button" onClick={() => { adopt(conflict.latest); setConflict(null); }}>Descartar mi borrador</button>
          </div>
        </Banner>
      )}
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}

      <div className="kp-split">
        <div className="kp-split-main">
          <HeaderCard header={header} invoice={invoice} uncertain={uncertainHeader} readOnly={approved} onChange={updateHeader} />

          {header.document_type !== "61" && (!approved || savedMatching) && (
            <ReceiptMatch
              api={api}
              invoice={invoice}
              header={header}
              lines={lines}
              ingredients={ingredients}
              readOnly={approved}
              onLines={(update) => {
                setLines(update);
                setDirty(true);
              }}
            />
          )}

          <div className="kp-lines-head">
            <h3 className="kp-section-title">Líneas</h3>
            <span className="kp-small kp-muted">
              {lines.length} líneas · {pendingLines ? `${pendingLines} por completar` : "todas decididas"}
            </span>
          </div>
          <ol className="kp-lines" aria-label="Líneas de la factura">
            {lines.map((l) => {
              const issues = issuesByLine.get(l.number) ?? [];
              const ing = ingredients.find((i) => i.id === l.stock_item_id);
              const src = sourceFor(l.number);
              return (
                <li key={l.number} className={`kp-line ${issues.length ? "kp-line--pending" : ""} ${l.decision === "exclude" ? "kp-line--excluded" : ""}`}>
                  <button type="button" className="kp-line-button" disabled={approved} onClick={() => setEditing({ number: l.number })}>
                    <span className="kp-line-num stock-mono">{l.number}</span>
                    <span className="kp-line-desc">
                      <strong className={src?.extracted?.uncertain_fields?.includes("description") && !l.verified ? "kp-uncertain" : ""}>
                        {l.description || "Línea sin descripción"}
                      </strong>
                      <span className="kp-small kp-muted">
                        {l.decision === "exclude"
                          ? `Excluida · ${l.evidence ?? ""}`
                          : ing
                            ? `→ ${ing.name}${l.save_mapping ? " · recordar" : ""}`
                            : "Sin ingrediente"}
                      </span>
                    </span>
                    <span className="kp-line-qty kp-small">
                      {l.decision === "exclude"
                        ? "—"
                        : l.receipt_line_id
                          ? `Facturado ${quantity(l.billed_quantity)} ${l.purchase_unit ?? ""} · llegó ${quantity(l.received_quantity)} ${l.stock_unit ?? ""}`
                          : l.invoiced_quantity && l.stock_unit
                          ? l.received_quantity
                            ? `${quantity(l.received_quantity)} de ${quantity(l.invoiced_quantity)} ${l.stock_unit}`
                            : `${quantity(l.invoiced_quantity)} ${l.stock_unit} · falta recibido`
                          : src?.extracted?.quantity
                            ? `Facturado ${quantity(src.extracted.quantity)} ${src.extracted.unit ?? ""}`.trim()
                            : "Sin cantidad"}
                    </span>
                    <span className="kp-money">{money(l.amount_clp)}</span>
                    <span className="kp-line-state">
                      {l.decision === null ? (
                        <span className="kp-chip kp-chip--attention">Decidir</span>
                      ) : issues.length ? (
                        <span className="kp-chip kp-chip--attention">{issues[0].message}</span>
                      ) : l.receipt_line_id && !l.delivery_confirmed ? (
                        <span className="kp-chip kp-chip--attention">Entrega sin confirmar</span>
                      ) : (
                        <span className="kp-chip kp-chip--ok">{l.decision === "confirm" ? "Confirmada" : l.decision === "modify" ? "Modificada" : "Excluida"}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {!approved && invoice.kind === "pdf" && (
            <button className="stock-button stock-button--outline kp-add-line" onClick={() => {
              const next = addedLine(lines);
              setLines((ls) => [...ls, next]);
              setDirty(true);
              setEditing({ number: next.number });
            }}>
              + Agregar línea
            </button>
          )}

          <Reconciliation rec={rec} header={header} />

          {!approved && (
            <div className="kp-actions-bar">
              <GatedButton label={matching ? "Guardar vinculación" : "Guardar revisión"} reason={saveReason} busy={saving} onClick={() => void save()} variant="outline" />
              <GatedButton label="Aprobar factura" reason={approveReason} onClick={() => setApproving(true)} />
            </div>
          )}
          {approved && (
            <Banner tone="ok" title={invoice.review_state === "approved_synced" ? "Aprobada · stock sumado" : invoice.review_state === "credit_linked" ? "Nota de crédito vinculada · solo precio" : "Aprobada · sin mover stock"}>
              {invoice.applied_sync ? (invoice.applied_sync.stock_sync_enabled ? "Se aprobó con stock activado." : "Se aprobó con stock desactivado.") : null}
            </Banner>
          )}
          <CostImpact api={api} invoiceId={invoice.id} approved={approved} />
        </div>
        <aside className="kp-split-original">
          <OriginalPane api={api} invoiceId={invoice.id} kind={invoice.kind} />
        </aside>
      </div>

      {showOriginal && (
        <Sheet title="Original" onClose={() => setShowOriginal(false)} wide>
          <OriginalPane api={api} invoiceId={invoice.id} kind={invoice.kind} />
        </Sheet>
      )}
      {editing && editingLine && (
        <LineEditor
          api={api}
          line={editingLine}
          source={sourceFor(editingLine.number)}
          ingredients={ingredients}
          syncEnabled={sync}
          receiptMode={matching}
          supplierRut={header.supplier_rut}
          focusField={editing.field}
          onClose={() => setEditing(null)}
          onApply={(updated) => {
            setLines((ls) => ls.map((l) => (l.number === updated.number ? updated : l)));
            setDirty(true);
            setEditing(null);
          }}
        />
      )}
      {approving && (
        <ApprovalSheet
          api={api}
          invoice={invoice}
          lines={lines}
          onClose={() => setApproving(false)}
          onSettings={onSettings}
          onApproved={(inv) => {
            adopt(inv);
            setApproving(false);
            setNotice({ tone: "ok", text: "Factura aprobada." });
          }}
          onLineProblem={(number, field) => {
            setApproving(false);
            void load().then(() => setEditing({ number, field }));
          }}
          onOpenInvoice={onOpen}
        />
      )}
    </div>
  );
}

function HeaderCard({
  header,
  invoice,
  uncertain,
  readOnly,
  onChange,
}: {
  header: HeaderDraft;
  invoice: Invoice;
  uncertain: Set<string>;
  readOnly: boolean;
  onChange: (patch: Partial<HeaderDraft>, verified?: string) => void;
}) {
  const moneyField = (field: "net_clp" | "iva_clp" | "exempt_clp" | "total_clp", label: string) => (
    <Field label={label} htmlFor={`kp-h-${field}`} uncertain={uncertain.has(field)}>
      <div className="kp-row">
        <input
          id={`kp-h-${field}`}
          className="kitchen-input kp-num"
          inputMode="numeric"
          readOnly={readOnly}
          defaultValue={String(header[field] ?? 0)}
          onChange={(e) => {
            const n = parseCLP(e.target.value);
            if (n !== null) onChange({ [field]: n }, field);
          }}
        />
        {uncertain.has(field) && !readOnly && (
          <button type="button" className="stock-text-button" onClick={() => onChange({}, field)}>
            verificar
          </button>
        )}
      </div>
    </Field>
  );
  const text = (field: "supplier_name" | "supplier_rut" | "folio" | "issue_date", label: string, type = "text") => (
    <Field label={label} htmlFor={`kp-h-${field}`} uncertain={uncertain.has(field)}>
      <div className="kp-row">
        <input
          id={`kp-h-${field}`}
          className="kitchen-input"
          type={type}
          readOnly={readOnly}
          defaultValue={header[field] ?? ""}
          onChange={(e) => onChange({ [field]: e.target.value }, field)}
        />
        {uncertain.has(field) && !readOnly && (
          <button type="button" className="stock-text-button" onClick={() => onChange({}, field)}>
            verificar
          </button>
        )}
      </div>
    </Field>
  );
  const needsAdjustment = Boolean(invoice.gross_amounts || (invoice.adjustments && invoice.adjustments.length));
  return (
    <details className="kp-card kp-header-card" open={uncertain.size > 0 || invoice.kind === "pdf"}>
      <summary>
        Encabezado · {money(header.total_clp)} total
      </summary>
      <div className="kp-grid-3">
        {text("supplier_name", "Proveedor")}
        {text("supplier_rut", "RUT")}
        <Field label="Tipo" htmlFor="kp-h-type" uncertain={uncertain.has("document_type")}>
          <select
            id="kp-h-type"
            className="kitchen-input"
            disabled={readOnly}
            value={header.document_type}
            onChange={(e) => onChange({ document_type: e.target.value }, "document_type")}
          >
            <option value="33">Factura (33)</option>
            <option value="34">Factura exenta (34)</option>
            <option value="61">Nota de crédito (61)</option>
          </select>
        </Field>
        {text("folio", "Folio")}
        {text("issue_date", "Fecha de emisión", "date")}
      </div>
      <div className="kp-grid-4">
        {moneyField("net_clp", "Neto")}
        {moneyField("iva_clp", "IVA")}
        {moneyField("exempt_clp", "Exento")}
        {moneyField("total_clp", "Total")}
      </div>
      {header.document_type === "61" && (
        <Field label="Factura original (ID)" htmlFor="kp-h-orig" hint="La nota de crédito ajusta solo precio; no devuelve stock.">
          <input id="kp-h-orig" className="kitchen-input" readOnly={readOnly} defaultValue={header.original_invoice_id ?? ""} onChange={(e) => onChange({ original_invoice_id: e.target.value })} />
        </Field>
      )}
      {needsAdjustment && (
        <Field label="Explicación del ajuste del documento" htmlFor="kp-h-adj" hint="El documento trae ajustes o montos brutos.">
          <textarea id="kp-h-adj" className="kitchen-input" rows={2} readOnly={readOnly} defaultValue={header.adjustment_evidence ?? ""} onChange={(e) => onChange({ adjustment_evidence: e.target.value })} />
        </Field>
      )}
    </details>
  );
}

function Reconciliation({ rec, header }: { rec: ReturnType<typeof reconcile>; header: HeaderDraft }) {
  return (
    <div className={`kp-card kp-reconcile ${rec.balanced ? "kp-reconcile--ok" : "kp-reconcile--gap"}`} aria-live="polite">
      <h3 className="kp-section-title">Cuadre</h3>
      <dl>
        <div><dt>Neto + IVA + exento</dt><dd className="kp-money">{money(header.net_clp + header.iva_clp + header.exempt_clp)}</dd></div>
        <div><dt>Total del documento</dt><dd className="kp-money">{money(header.total_clp)}</dd></div>
        <div><dt>Líneas suman (neto)</dt><dd className="kp-money">{money(rec.linesNet)} de {money(header.net_clp)}</dd></div>
        {header.exempt_clp > 0 || rec.linesExempt > 0 ? (
          <div><dt>Líneas exentas</dt><dd className="kp-money">{money(rec.linesExempt)} de {money(header.exempt_clp)}</dd></div>
        ) : null}
      </dl>
      <p className="kp-small">
        {rec.balanced
          ? "✓ Cuadra"
          : [rec.totalGap ? `Total difiere en ${money(rec.totalGap)}` : null, rec.netGap ? `faltan ${money(rec.netGap)} en líneas netas` : null, rec.exemptGap ? `faltan ${money(rec.exemptGap)} exentos` : null]
              .filter(Boolean)
              .join(" · ")}
      </p>
    </div>
  );
}
