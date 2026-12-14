"use client";
import { useEffect, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { momentLabel, money, parseCLP, parseDecimal, quantity } from "../../../../src/kitchen-purchasing/format";
import {
  lineIssues,
  multiplyDecimal,
  uniqueIssues,
  unlinkLine,
  type LineDraft,
} from "../../../../src/kitchen-purchasing/invoice";
import type {
  Ingredient,
  InvoiceLine,
  PurchaseMapping,
  ReceiptCandidates,
} from "../../../../src/kitchen-purchasing/types";
import { IngredientPicker } from "./IngredientPicker";
import { Banner, Field, Sheet } from "./ui";

const DECISIONS = [
  { id: "confirm", label: "Confirmar", hint: "Lo leído está bien" },
  { id: "modify", label: "Modificar", hint: "Corrijo descripción, monto o cantidades" },
  { id: "exclude", label: "Excluir", hint: "No es un ingrediente de cocina" },
] as const;

function localInput(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function LineEditor({
  api,
  line,
  source,
  ingredients,
  syncEnabled,
  supplierRut,
  focusField,
  receiptMode = false,
  onApply,
  onClose,
}: {
  api: PurchasingAPI;
  line: LineDraft;
  source: InvoiceLine | undefined;
  ingredients: Ingredient[];
  syncEnabled: boolean;
  supplierRut: string;
  focusField?: string;
  /** Invoice is matched to a kitchen receipt: stock fields come from the receipt. */
  receiptMode?: boolean;
  onApply: (line: LineDraft) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<LineDraft>(line);
  const [mappings, setMappings] = useState<PurchaseMapping[] | null>(null);
  const [candidates, setCandidates] = useState<ReceiptCandidates | null>(null);
  const [candidateError, setCandidateError] = useState("");
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [amountText, setAmountText] = useState(String(line.amount_clp ?? ""));
  const [costText, setCostText] = useState(String(line.cost_clp ?? line.amount_clp ?? ""));
  const [convText, setConvText] = useState(line.conversion ?? "");
  const [invText, setInvText] = useState(line.invoiced_quantity ?? "");
  const [recText, setRecText] = useState(line.received_quantity ?? "");
  const [tried, setTried] = useState(false);
  const extracted = source?.extracted;
  const uncertain = new Set(extracted?.uncertain_fields ?? []);
  const set = (patch: Partial<LineDraft>) => setDraft((d) => ({ ...d, ...patch }));

  useEffect(() => {
    if (!draft.stock_item_id) return setMappings(null);
    let live = true;
    api
      .purchaseMappings(draft.stock_item_id)
      .then((r) => live && setMappings(r.mappings ?? []))
      .catch(() => live && setMappings([]));
    return () => {
      live = false;
    };
  }, [api, draft.stock_item_id]);

  async function loadCandidates() {
    if (!draft.stock_item_id) return;
    setLoadingCandidates(true);
    setCandidateError("");
    try {
      const r = await api.receiptCandidates(draft.stock_item_id, {
        received_at: draft.received_at,
        quantity: draft.received_quantity && draft.received_quantity !== "0" ? draft.received_quantity : undefined,
        limit: 30,
      });
      setCandidates(r);
      set({ stock_revision: r.stock_revision });
    } catch (e) {
      setCandidateError(errorMessage(e));
    } finally {
      setLoadingCandidates(false);
    }
  }

  useEffect(() => {
    if (focusField === "stock_action" || focusField === "movement_id") void loadCandidates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const issues = uniqueIssues(lineIssues(draft, extracted, syncEnabled, receiptMode));
  const linked = Boolean(draft.receipt_line_id);
  const [billedText, setBilledText] = useState(line.billed_quantity ?? "");
  const issueFor = (field: string) => (tried ? issues.find((i) => i.field === field)?.message : undefined);
  const editable = draft.decision === "modify" || draft.added;
  const ingredient = ingredients.find((i) => i.id === draft.stock_item_id);
  const receivedPositive = Boolean(draft.received_quantity && Number(draft.received_quantity) > 0);
  const shortage =
    draft.invoiced_quantity && draft.received_quantity && Number(draft.received_quantity) < Number(draft.invoiced_quantity)
      ? Math.round(((Number(draft.invoiced_quantity) - Number(draft.received_quantity)) / Number(draft.invoiced_quantity)) * (draft.cost_clp ?? draft.amount_clp))
      : 0;
  const siblings = (mappings ?? []).filter((m) => !(m.supplier_rut === supplierRut && m.source_label === draft.description));

  function apply() {
    setTried(true);
    if (issues.length) return;
    onApply(draft);
  }

  return (
    <Sheet
      title={`Línea ${draft.number}${draft.description ? " · " + draft.description : ""}`}
      onClose={onClose}
      wide
      footer={
        <div className="kp-sheet-actions">
          {tried && issues.length > 0 && <p className="kp-gated-reason">Falta: {issues.map((i) => i.message.toLowerCase()).join(" · ")}</p>}
          <button className="stock-button" data-autofocus={focusField ? undefined : true} onClick={apply}>
            Aplicar a la línea
          </button>
        </div>
      }
    >
      {extracted && (
        <div className="kp-extracted">
          <p className="stock-mono kp-small">LEÍDO DEL DOCUMENTO</p>
          <p>
            <span className={uncertain.has("description") ? "kp-uncertain" : ""}>{extracted.description}</span>
            {extracted.detail ? <span className="kp-muted"> · {extracted.detail}</span> : null}
          </p>
          <p className="kp-small">
            <span className={uncertain.has("quantity") ? "kp-uncertain" : ""}>{quantity(extracted.quantity)} {extracted.unit ?? ""}</span>
            {extracted.unit_price ? (
              <>
                {" × "}
                <span className={uncertain.has("unit_price") ? "kp-uncertain" : ""}>{extracted.unit_price}</span>
              </>
            ) : null}
            {extracted.unit_price ? " = " : " · "}
            <span className={uncertain.has("amount_clp") ? "kp-uncertain" : ""}>{money(extracted.amount_clp)}</span>
            {extracted.exempt ? " · exento" : ""}
            {extracted.sku ? ` · SKU ${extracted.sku}` : ""}
          </p>
          {extracted.sku_ambiguous && <Banner tone="attention">El SKU se repite en esta factura con otro producto. Elige el ingrediente con cuidado.</Banner>}
          {uncertain.size > 0 && (
            <label className="kp-check">
              <input type="checkbox" checked={draft.verified} onChange={(e) => set({ verified: e.target.checked })} />
              Verifiqué los valores subrayados contra el original
            </label>
          )}
        </div>
      )}

      <fieldset className="kp-fieldset">
        <legend>Decisión</legend>
        <div className="kp-segment" role="radiogroup" aria-label="Decisión">
          {DECISIONS.map((d) => (
            <label key={d.id} className="kp-segment-option">
              <input
                type="radio"
                name={`decision-${draft.number}`}
                checked={draft.decision === d.id}
                onChange={() =>
                  // An excluded line never keeps a receipt link.
                  setDraft((cur) =>
                    d.id === "exclude"
                      ? { ...unlinkLine(cur), decision: d.id, save_mapping: false }
                      : { ...cur, decision: d.id },
                  )
                }
              />
              <span>
                <strong>{d.label}</strong>
                <span className="kp-small kp-muted">{d.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {issueFor("decision") && <p className="kp-error">{issueFor("decision")}</p>}
      </fieldset>

      {draft.decision === "exclude" ? (
        <Field label="Motivo de exclusión" htmlFor="kp-exclude" error={issueFor("evidence")}>
          <textarea id="kp-exclude" className="kitchen-input" rows={2} value={draft.evidence ?? ""} onChange={(e) => set({ evidence: e.target.value })} placeholder="Ej.: flete, artículo de aseo" />
        </Field>
      ) : draft.decision ? (
        <>
          {editable && (
            <div className="kp-grid-2">
              <Field label="Descripción" htmlFor="kp-desc" error={issueFor("description")}>
                <input id="kp-desc" className="kitchen-input" value={draft.description} onChange={(e) => set({ description: e.target.value })} />
              </Field>
              <Field label="Monto neto de la línea (CLP)" htmlFor="kp-amount">
                <input
                  id="kp-amount"
                  className="kitchen-input"
                  inputMode="numeric"
                  value={amountText}
                  onChange={(e) => {
                    setAmountText(e.target.value);
                    const n = parseCLP(e.target.value);
                    if (n !== null) set({ amount_clp: n });
                  }}
                />
              </Field>
            </div>
          )}

          {linked ? (
            <fieldset className="kp-fieldset">
              <legend>Facturado · vinculado a la recepción</legend>
              <p className="kp-small kp-muted">
                Ingrediente {ingredient?.name ?? "de la recepción"} · llegó {quantity(draft.received_quantity)} {draft.stock_unit}. Lo que llegó, la conversión y el stock
                vienen de la recepción; cambia el artículo en la tabla de vinculación.
              </p>
              <div className="kp-grid-2">
                <Field
                  label="Cantidad facturada"
                  htmlFor="kp-billed"
                  error={issueFor("billed_quantity")}
                  hint={draft.decision === "modify" ? "Tal como la cobra el proveedor" : "Para corregirla, marca Modificar"}
                >
                  <input
                    id="kp-billed"
                    className="kitchen-input"
                    inputMode="decimal"
                    maxLength={32}
                    readOnly={draft.decision !== "modify"}
                    value={billedText}
                    onChange={(e) => {
                      setBilledText(e.target.value);
                      const v = e.target.value.trim().replace(",", ".");
                      set({ billed_quantity: /^\d+(\.\d+)?$/.test(v) ? v : "", delivery_confirmed: false });
                    }}
                  />
                </Field>
                <Field label="Unidad facturada" htmlFor="kp-billed-unit" hint="kg, caja, un…">
                  <input
                    id="kp-billed-unit"
                    className="kitchen-input"
                    readOnly={draft.decision !== "modify"}
                    value={draft.purchase_unit ?? ""}
                    onChange={(e) => set({ purchase_unit: e.target.value, delivery_confirmed: false })}
                  />
                </Field>
              </div>
            </fieldset>
          ) : (
            <>
          <IngredientPicker
              id={`kp-ing-${draft.number}`}
              ingredients={ingredients}
              value={draft.stock_item_id}
              onChange={(i) => set({ stock_item_id: i.id, stock_unit: i.unit ?? undefined, stock_revision: undefined, movement_id: undefined })}
            />
            {issueFor("stock_item_id") && <p className="kp-error">{issueFor("stock_item_id")}</p>}
            {siblings.length > 0 && (
              <p className="kp-small kp-muted">
                También facturada como:{" "}
                {siblings.slice(0, 3).map((m, i) => (
                  <span key={i}>
                    {i ? " · " : ""}
                    {m.source_label} ({m.supplier_name ?? m.supplier_rut}{m.pack ? `, ${m.pack}` : ""})
                  </span>
                ))}
              </p>
            )}
  
            <fieldset className="kp-fieldset">
              <legend>Recordar</legend>
              <label className="kp-check">
                <input type="radio" name={`map-${draft.number}`} checked={!draft.save_mapping} onChange={() => set({ save_mapping: false })} />
                Solo esta factura
              </label>
              <label className="kp-check">
                <input
                  type="radio"
                  name={`map-${draft.number}`}
                  checked={Boolean(draft.save_mapping)}
                  onChange={() => set({ save_mapping: true, mapping_revision: draft.mapping_revision ?? source?.suggested_mapping?.revision ?? 0 })}
                />
                Recordar para este proveedor
              </label>
              {draft.save_mapping && (
                <div className="kp-grid-2">
                  <Field label="Unidad de compra" htmlFor="kp-pu" error={issueFor("purchase_unit")} hint="Como viene en la factura: caja, saco, kg…">
                    <input id="kp-pu" className="kitchen-input" value={draft.purchase_unit ?? ""} onChange={(e) => set({ purchase_unit: e.target.value })} />
                  </Field>
                  <Field label="Formato (opcional)" htmlFor="kp-pack" hint="Ej.: caja 12 un">
                    <input id="kp-pack" className="kitchen-input" value={draft.pack ?? ""} onChange={(e) => set({ pack: e.target.value })} />
                  </Field>
                </div>
              )}
            </fieldset>
  
            <fieldset className="kp-fieldset">
              <legend>Cantidad en unidad de stock{draft.stock_unit ? ` (${draft.stock_unit})` : ""}</legend>
              <label className="kp-check">
                <input
                  type="radio"
                  name={`conv-${draft.number}`}
                  checked={draft.conversionMode === "fixed"}
                  onChange={() => set({ conversionMode: "fixed" })}
                />
                Conversión fija · 1 {extracted?.unit ?? "unidad de compra"} = N {draft.stock_unit ?? "unidad de stock"}
              </label>
              <label className="kp-check">
                <input
                  type="radio"
                  name={`conv-${draft.number}`}
                  checked={draft.conversionMode === "measured"}
                  onChange={() => set({ conversionMode: "measured", conversion: undefined })}
                />
                Peso o medida de esta entrega
              </label>
              {draft.conversionMode === "fixed" ? (
                <Field label={`N ${draft.stock_unit ?? ""} por ${extracted?.unit ?? "unidad"}`} htmlFor="kp-conv" error={issueFor("conversion")}>
                  <input
                    id="kp-conv"
                    className="kitchen-input"
                    inputMode="decimal"
                    value={convText}
                    onChange={(e) => {
                      setConvText(e.target.value);
                      const c = parseDecimal(e.target.value);
                      const invoiced = c && extracted?.quantity ? multiplyDecimal(extracted.quantity, c) : null;
                      set({ conversion: c ?? undefined, invoiced_quantity: invoiced ?? draft.invoiced_quantity });
                      if (invoiced) setInvText(invoiced);
                    }}
                  />
                </Field>
              ) : null}
              <div className="kp-grid-2">
                <Field
                  label={`Facturado (${draft.stock_unit ?? "unidad de stock"})`}
                  htmlFor="kp-inv"
                  error={issueFor("invoiced_quantity")}
                  hint={draft.conversionMode === "fixed" ? "Calculado con la conversión" : "Lo que dice la factura, en unidad de stock"}
                >
                  <input
                    id="kp-inv"
                    className="kitchen-input"
                    inputMode="decimal"
                    readOnly={draft.conversionMode === "fixed"}
                    value={invText}
                    onChange={(e) => {
                      setInvText(e.target.value);
                      set({ invoiced_quantity: parseDecimal(e.target.value) ?? "" });
                    }}
                  />
                </Field>
                <Field label={`Recibido (${draft.stock_unit ?? "unidad de stock"})`} htmlFor="kp-rec" error={issueFor("received_quantity")} hint="Siempre lo ingresa quien recibe. 0 si no llegó.">
                  <input
                    id="kp-rec"
                    className="kitchen-input"
                    inputMode="decimal"
                    data-autofocus={focusField === "received_quantity" ? true : undefined}
                    value={recText}
                    onChange={(e) => {
                      setRecText(e.target.value);
                      set({ received_quantity: parseDecimal(e.target.value) ?? (e.target.value.trim() === "0" ? "0" : "") });
                    }}
                  />
                </Field>
              </div>
              {shortage > 0 && <p className="kp-small kp-attention-text">Faltante en disputa: {money(shortage)} no recibido. El costo usa lo facturado; el stock, lo recibido.</p>}
            </fieldset>
            </>
          )}

          <div className="kp-grid-2">
            <Field label="Base de costo" htmlFor="kp-basis">
              <select id="kp-basis" className="kitchen-input" value={draft.cost_basis ?? "net"} onChange={(e) => set({ cost_basis: e.target.value as LineDraft["cost_basis"] })}>
                <option value="net">Neto (IVA recuperable)</option>
                <option value="gross_nonrecoverable">Bruto (IVA no recuperable)</option>
              </select>
            </Field>
            <Field label="Costo de la línea (CLP)" htmlFor="kp-cost" hint="Normalmente igual al monto">
              <input
                id="kp-cost"
                className="kitchen-input"
                inputMode="numeric"
                value={costText}
                onChange={(e) => {
                  setCostText(e.target.value);
                  const n = parseCLP(e.target.value);
                  if (n !== null) set({ cost_clp: n });
                }}
              />
            </Field>
          </div>

          <Field label="Nota de recepción y evidencia" htmlFor="kp-evidence" error={issueFor("evidence")} hint="Peso medido, diferencia recibida, motivo del costo distinto…">
            <textarea id="kp-evidence" className="kitchen-input" rows={2} value={draft.evidence ?? ""} onChange={(e) => set({ evidence: e.target.value })} />
          </Field>

          {syncEnabled && receivedPositive && !linked && (
            <fieldset className="kp-fieldset">
              <legend>Entrada al stock</legend>
              <Field label="Llegó el" htmlFor="kp-received-at" error={issueFor("received_at")}>
                <input
                  id="kp-received-at"
                  type="datetime-local"
                  className="kitchen-input"
                  value={localInput(draft.received_at)}
                  onChange={(e) => set({ received_at: e.target.value ? new Date(e.target.value).toISOString() : undefined, stock_revision: undefined })}
                />
              </Field>
              <button type="button" className="stock-button stock-button--outline" disabled={!draft.stock_item_id || loadingCandidates} onClick={() => void loadCandidates()}>
                {loadingCandidates ? "Cargando stock…" : candidates ? "Actualizar stock actual" : "Cargar stock actual"}
              </button>
              {issueFor("stock_revision") && <p className="kp-error">{issueFor("stock_revision")}</p>}
              {candidateError && <Banner tone="blocking">{candidateError}</Banner>}
              {candidates && (
                <div className="kp-candidates" role="radiogroup" aria-label="Cómo entra al stock">
                  <label className="kp-check">
                    <input type="radio" name={`act-${draft.number}`} checked={draft.stock_action === "add"} onChange={() => set({ stock_action: "add", movement_id: undefined })} />
                    Sumar {quantity(draft.received_quantity)} {draft.stock_unit} al stock (requiere nota de recepción)
                  </label>
                  {candidates.candidates.map((c) => (
                    <label key={c.movement_id} className="kp-check">
                      <input
                        type="radio"
                        name={`act-${draft.number}`}
                        checked={draft.movement_id === c.movement_id}
                        onChange={() => set({ stock_action: c.action, movement_id: c.movement_id })}
                      />
                      {c.action === "link_existing"
                        ? `Ya se registró: entrada ${quantity(c.quantity)} ${candidates.stock_unit ?? ""} · ${momentLabel(c.recorded_at)}${c.actor_name ? " · " + c.actor_name : ""}`
                        : `Ya estaba en el conteo físico · observado ${momentLabel(c.observed_at)}${c.actor_name ? " · " + c.actor_name : ""}`}
                    </label>
                  ))}
                  {candidates.candidates.length === 0 && <p className="kp-small kp-muted">No hay entradas ni conteos que coincidan.</p>}
                  {issueFor("stock_action") && <p className="kp-error">{issueFor("stock_action")}</p>}
                  {issueFor("movement_id") && <p className="kp-error">{issueFor("movement_id")}</p>}
                </div>
              )}
              {ingredient && candidates && <p className="kp-small kp-muted">Stock de {ingredient.name}: revisión {candidates.stock_revision}.</p>}
            </fieldset>
          )}
        </>
      ) : null}
    </Sheet>
  );
}
