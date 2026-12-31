"use client";
import { useCallback, useEffect, useState } from "react";
import { PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { money } from "../../../../src/kitchen-purchasing/format";
import {
  approvalLedger,
  approvalRequestId,
  draftsFromInvoice,
  forgetApprovalRequest,
} from "../../../../src/kitchen-purchasing/invoice";
import type { Invoice, Settings } from "../../../../src/kitchen-purchasing/types";
import { sessionStore } from "../../../../src/lib/session-store";
import { Banner, Loading, Sheet, newRequestId } from "./ui";

const LINE_CODES = new Set(["stock_revision_changed", "receipt_count_overlap", "physical_count_required", "possible_existing_receipt", "movement_already_linked", "receipt_evidence_required", "receiving_evidence_required"]);
/** Receipt-linked problems are about the match, not about stock posting. */
const RECEIPT_LINE_CODES = new Set(["delivery_confirmation_required", "receipt_quantity_mismatch", "billed_quantity_mismatch", "receipt_line_required", "receipt_line_already_linked", "receipt_item_mismatch"]);

export function ApprovalSheet({
  api,
  invoice,
  onClose,
  onSettings,
  onApproved,
  onLineProblem,
  onOpenInvoice,
}: {
  api: PurchasingAPI;
  invoice: Invoice;
  onClose: () => void;
  onSettings: (s: Settings) => void;
  onApproved: (invoice: Invoice) => void;
  onLineProblem: (lineNumber: number, field?: string) => void;
  onOpenInvoice: (id: string) => void;
}) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<{ text: string; ambiguous?: boolean; reused?: boolean; line?: number; field?: string; existing?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [settingsChanged, setSettingsChanged] = useState(false);

  const readSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings(s);
      onSettings(s);
    } catch (e) {
      setError({ text: errorMessage(e) });
    }
  }, [api, onSettings]);

  useEffect(() => {
    void readSettings();
  }, [readSettings]);

  const saved = draftsFromInvoice(invoice);
  const linked = saved.some((l) => Boolean(l.receipt_line_id));
  // A receipt-linked invoice never moves stock, whatever the legacy setting says.
  const sync = (settings?.stock_sync_enabled ?? false) && !linked;
  const ledger = approvalLedger(saved, sync);
  const excluded = saved.filter((l) => l.decision === "exclude");

  async function approve(forceNewId = false) {
    if (!settings) return;
    const store = sessionStore();
    const fingerprint = `${invoice.revision}:${settings.revision}`;
    if (forceNewId) forgetApprovalRequest(invoice.id, store);
    const { request_id } = approvalRequestId(invoice.id, fingerprint, store, newRequestId);
    setBusy(true);
    setError(null);
    try {
      const approved = await api.approveInvoice(invoice.id, {
        expected_revision: invoice.revision,
        expected_settings_revision: settings.revision,
        request_id,
      });
      forgetApprovalRequest(invoice.id, store);
      onApproved(approved);
    } catch (e) {
      if (!(e instanceof PurchasingRequestError)) return setError({ text: errorMessage(e) });
      if (e.code === "settings_revision" && e.problem?.latest_settings) {
        setSettings(e.problem.latest_settings);
        onSettings(e.problem.latest_settings);
        setSettingsChanged(true);
        return setError({ text: "Cambió el modo de stock mientras aprobabas. Revisa el resumen otra vez antes de aprobar." });
      }
      if (e.code === "request_reused") return setError({ text: errorMessage(e), reused: true });
      if (e.code === "invoice_revision") return setError({ text: "Alguien guardó esta factura. Cierra y revisa la versión nueva antes de aprobar." });
      if (e.problem?.existing_invoice_id) return setError({ text: errorMessage(e), existing: e.problem.existing_invoice_id });
      if ((LINE_CODES.has(e.code) || RECEIPT_LINE_CODES.has(e.code)) && e.problem?.line_number)
        return setError({ text: errorMessage(e), line: e.problem.line_number, field: RECEIPT_LINE_CODES.has(e.code) ? undefined : "stock_action" });
      if (e.ambiguous)
        return setError({
          text: "No sabemos si se aprobó. Reintenta: usamos la misma solicitud, así que no se duplica.",
          ambiguous: true,
        });
      setError({ text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  async function checkState() {
    try {
      const fresh = await api.getInvoice(invoice.id);
      if (fresh.approved_at) {
        forgetApprovalRequest(invoice.id, sessionStore());
        onApproved(fresh);
      } else setError({ text: "Todavía no está aprobada. Puedes reintentar.", ambiguous: true });
    } catch (e) {
      setError({ text: errorMessage(e), ambiguous: true });
    }
  }

  return (
    <Sheet
      title="Aprobar factura"
      onClose={onClose}
      wide
      footer={
        <div className="kp-sheet-actions">
          {error?.ambiguous ? (
            <>
              <button className="stock-button" disabled={busy} onClick={() => void approve()}>
                {busy ? "Reintentando…" : "Reintentar aprobación"}
              </button>
              <button className="stock-text-button" onClick={() => void checkState()}>Comprobar estado</button>
            </>
          ) : error?.reused ? (
            <button className="stock-button" disabled={busy} onClick={() => void approve(true)}>Confirmar de nuevo</button>
          ) : error?.line ? (
            <button className="stock-button" onClick={() => onLineProblem(error.line!, error.field)}>Ir a la línea {error.line}</button>
          ) : (
            <button className="stock-button" data-autofocus disabled={!settings || busy} onClick={() => void approve()}>
              {busy ? "Aprobando…" : sync ? "Aprobar y sumar al stock" : "Aprobar sin mover stock"}
            </button>
          )}
        </div>
      }
    >
      {!settings ? (
        <Loading label="Leyendo el modo de stock…" />
      ) : (
        <>
          <p className={`kp-sync ${sync ? "kp-sync--on" : ""}`}>
            {linked
              ? "Ni vincular ni aprobar esta factura modifica el stock: cocina ya lo registró en la recepción. Se publican los costos."
              : sync
                ? "Stock activado: lo recibido se suma al stock de cocina."
                : "Stock desactivado: se registran precios y costos; el stock no se mueve."}
          </p>
          {settingsChanged && <Banner tone="attention">El modo de stock cambió. Este resumen ya refleja el modo nuevo.</Banner>}
          <h3 className="kp-section-title">Qué pasa al aprobar</h3>
          <ul className="kp-ledger">
            {ledger.map((row) => (
              <li key={row.number} className={`kp-ledger-row kp-ledger-row--${row.tone}`}>
                <span className="stock-mono kp-small">{row.number}</span>
                <span>{row.description}</span>
                <span className="kp-small">{row.text}</span>
              </li>
            ))}
            {excluded.map((l) => (
              <li key={l.number} className="kp-ledger-row kp-ledger-row--none">
                <span className="stock-mono kp-small">{l.number}</span>
                <span>{l.description}</span>
                <span className="kp-small kp-muted">Excluida · {money(l.amount_clp)} queda en el cuadre</span>
              </li>
            ))}
          </ul>
          <p className="kp-small kp-muted">Los precios nuevos se comparan con compras anteriores del mismo proveedor, producto y formato.</p>
        </>
      )}
      {error && (
        <Banner
          tone={error.ambiguous ? "attention" : "blocking"}
          actions={error.existing ? <button className="stock-button stock-button--outline" onClick={() => onOpenInvoice(error.existing!)}>Abrir factura</button> : undefined}
        >
          {error.text}
        </Banner>
      )}
    </Sheet>
  );
}
