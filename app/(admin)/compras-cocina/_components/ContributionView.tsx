"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { GAP_LABELS, errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money, momentLabel, parseCLP, percent } from "../../../../src/kitchen-purchasing/format";
import { isReviewed } from "../../../../src/kitchen-purchasing/sales";
import {
  buildStock,
  clearValues,
  createRequestGate,
  draftBinding,
  readDraft,
  staleSources,
  stockIssues,
  unitDrift,
  windowKey,
  type StockDraft,
  type StockDraftRow,
} from "../../../../src/kitchen-purchasing/depletion";
import type { ContributionGap, ContributionInput, ContributionReport, Ingredient, SalesImport } from "../../../../src/kitchen-purchasing/types";
import { sessionStore } from "../../../../src/lib/session-store";
import { Banner, Field, GatedButton, Loading, Value } from "./ui";
import { DepletionResults, StockInputs } from "./StockReconciliation";

export function groupGaps(gaps: ContributionGap[]): { code: string; label: string; count: number; details: string[] }[] {
  const by = new Map<string, { code: string; label: string; count: number; details: string[] }>();
  for (const g of gaps) {
    const code = g.code ?? "otro";
    const entry = by.get(code) ?? { code, label: GAP_LABELS[code] ?? g.detail ?? code, count: 0, details: [] };
    entry.count++;
    if (g.detail && entry.details.length < 12) entry.details.push(g.detail);
    by.set(code, entry);
  }
  return [...by.values()].sort((a, b) => b.count - a.count);
}

function windowLabel(w: string): string {
  const [f, t] = w.split(":");
  return f && t ? `${dateLabel(f)} – ${dateLabel(t)}` : "otro período";
}

export function ContributionView({ api, importId }: { api: PurchasingAPI; importId?: string }) {
  const [imports, setImports] = useState<SalesImport[] | null>(null);
  const [selected, setSelected] = useState(importId ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [days, setDays] = useState("");
  const [fixed, setFixed] = useState("");
  // A report is only "current" while the exact payload it was computed from
  // is still the payload the form would send now.
  const [result, setResult] = useState<{ report: ContributionReport; key: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const gate = useRef(createRequestGate());
  const [ingredients, setIngredients] = useState<Ingredient[] | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [draft, setDraftState] = useState<StockDraft>({ window: "", rows: [] });
  const stockRows = draft.rows;
  const draftKey = selected ? `kp-stock-draft:${selected}` : "";
  const binding = draftBinding(draft, from, to);

  const draftRef = useRef(draft);
  draftRef.current = draft;
  const windowRef = useRef({ from, to });
  windowRef.current = { from, to };
  const setDraft = useCallback(
    (next: StockDraft) => {
      draftRef.current = next;
      setDraftState(next);
      if (!draftKey) return;
      try {
        sessionStore()?.setItem(draftKey, JSON.stringify(next));
      } catch {}
    },
    [draftKey],
  );
  // Editing never confirms a mismatched window: values entered for another
  // period keep that period's label until the operator reconfirms or clears.
  const setStockRows = useCallback(
    (fn: (rows: StockDraftRow[]) => StockDraftRow[]) => {
      const current = draftRef.current;
      const { from: f, to: t } = windowRef.current;
      const rows = fn(current.rows);
      const window = draftBinding(current, f, t) === "mismatch" ? current.window : windowKey(f, t);
      setDraft({ window, rows });
    },
    [setDraft],
  );

  const loadCatalog = useCallback(() => {
    setCatalogError("");
    setIngredients(null);
    api.ingredients().then(setIngredients).catch((e) => setCatalogError(errorMessage(e)));
  }, [api]);
  useEffect(loadCatalog, [loadCatalog]);

  useEffect(() => {
    api.listSalesImports().then((r) => setImports(r.imports)).catch((e) => { setImports([]); setError(errorMessage(e)); });
  }, [api]);
  const imp = useMemo(() => imports?.find((i) => i.id === selected), [imports, selected]);
  // Loading an import restores its unsent draft (this tab only) together
  // with the window it was entered for, so a reload cannot rebind values.
  useEffect(() => {
    if (!imp) return;
    let saved: StockDraft | null = null;
    try {
      saved = readDraft(sessionStore()?.getItem(`kp-stock-draft:${imp.id}`));
    } catch {}
    const [f, t] = (saved?.window ?? "").split(":");
    const inside = f && t && f <= t && f >= imp.from && t <= imp.to;
    setFrom(inside ? f : imp.from);
    setTo(inside ? t : imp.to);
    draftRef.current = saved ?? { window: "", rows: [] };
    setDraftState(draftRef.current);
    setResult(null);
  }, [imp]);

  const dayCount = Number(days);
  const issues = stockIssues(stockRows);
  const drift = ingredients ? unitDrift(stockRows, ingredients) : [];
  const staleCounts = stockRows.filter((r) => staleSources(r, from, to).length > 0);
  const fixedValue = fixed.trim() ? parseCLP(fixed) : null;
  const reason = !imp
    ? "elige una importación revisada"
    : !isReviewed(imp)
      ? "guarda la revisión de ventas primero"
      : !from || !to || from > to
        ? "revisa las fechas"
        : from < imp.from || to > imp.to
          ? "las fechas deben quedar dentro del archivo"
          : !Number.isInteger(dayCount) || dayCount < 1
            ? "indica los días de servicio"
            : fixed.trim() && fixedValue === null
              ? "revisa el costo fijo"
              : stockRows.length > 0 && catalogError
                ? "carga el catálogo de ingredientes"
                : stockRows.length > 0 && ingredients === null
                  ? "cargando el catálogo de ingredientes"
                  : drift.length > 0
                    ? "un ingrediente cambió de unidad"
                    : binding === "mismatch"
                      ? "confirma el inventario para estas fechas"
                      : staleCounts.length > 0
                        ? "vuelve a elegir los conteos del libro"
                        : issues.length > 0
                          ? "revisa las cantidades del inventario"
                          : undefined;

  const payload: ContributionInput | null =
    reason || !imp
      ? null
      : {
          sales_import_id: imp.id,
          from,
          to,
          service_days: dayCount,
          ...(fixedValue !== null ? { fixed_cost_allocation_clp: fixedValue } : {}),
          ...(stockRows.length ? { stock: buildStock(stockRows) } : {}),
        };
  const currentKey = payload ? JSON.stringify(payload) : null;
  const report = result?.report ?? null;
  const reportStale = result !== null && result.key !== currentKey;

  async function run() {
    if (!payload || !currentKey) return;
    const token = gate.current.begin();
    const key = currentKey;
    setBusy(true);
    setError("");
    try {
      const next = await api.contribution(payload);
      if (gate.current.isLatest(token)) setResult({ report: next, key });
    } catch (e) {
      if (gate.current.isLatest(token)) setError(errorMessage(e));
    } finally {
      if (gate.current.isLatest(token)) setBusy(false);
    }
  }

  const gaps = report ? groupGaps(report.gaps ?? []) : [];
  return (
    <div className="kp-contribution">
      <h2 className="kp-section-title">Contribución</h2>
      <p className="kp-small kp-muted">Estimación con costo de reposición, desde ventas SumUp revisadas. No es valor de inventario.</p>
      <div className="kp-card kp-contribution-form">
        {imports === null ? (
          <Loading />
        ) : (
          <Field label="Importación de ventas" htmlFor="kp-ct-import" hint="Solo las importaciones con revisión guardada se pueden usar.">
            <select id="kp-ct-import" className="kitchen-input" value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="">Elige…</option>
              {imports.map((i) => (
                <option key={i.id} value={i.id} disabled={!isReviewed(i)}>
                  {dateLabel(i.from)} – {dateLabel(i.to)} · {isReviewed(i) ? `revisada ${momentLabel(i.reviewed_at)}` : "sin revisión guardada"}
                </option>
              ))}
            </select>
          </Field>
        )}
        <div className="kp-grid-4">
          <Field label="Desde" htmlFor="kp-ct-from">
            <input id="kp-ct-from" type="date" className="kitchen-input" min={imp?.from} max={imp?.to} value={from} onChange={(e) => setFrom(e.target.value)} disabled={!imp} />
          </Field>
          <Field label="Hasta" htmlFor="kp-ct-to">
            <input id="kp-ct-to" type="date" className="kitchen-input" min={imp?.from} max={imp?.to} value={to} onChange={(e) => setTo(e.target.value)} disabled={!imp} />
          </Field>
          <Field label="Días de servicio" htmlFor="kp-ct-days" hint="Días que abrió la cocina en el período">
            <input id="kp-ct-days" className="kitchen-input kp-num" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Costo fijo asignado (opcional)" htmlFor="kp-ct-fixed">
            <input id="kp-ct-fixed" className="kitchen-input kp-num" inputMode="numeric" value={fixed} onChange={(e) => setFixed(e.target.value)} />
          </Field>
        </div>
        {imp && <p className="kp-small kp-muted">El archivo cubre {dateLabel(imp.from)} – {dateLabel(imp.to)}.</p>}
        {imp && (
          <StockInputs
            api={api}
            ingredients={ingredients}
            catalogError={catalogError}
            onRetryCatalog={loadCatalog}
            rows={stockRows}
            setRows={setStockRows}
            from={from}
            to={to}
            report={reportStale ? null : report}
          />
        )}
        {binding === "mismatch" && (
          <Banner
            tone="blocking"
            title="El inventario es de otras fechas"
            actions={
              <>
                <button type="button" className="stock-button stock-button--outline" onClick={() => setDraft({ window: windowKey(from, to), rows: stockRows })}>
                  Siguen valiendo
                </button>
                <button type="button" className="stock-text-button" onClick={() => setDraft({ window: windowKey(from, to), rows: clearValues(stockRows) })}>
                  Vaciar cantidades
                </button>
              </>
            }
          >
            Los valores se anotaron para {windowLabel(draft.window)}. Las cantidades dependen del período: confírmalas para {dateLabel(from)} – {dateLabel(to)} o vacíalas.
          </Banner>
        )}
        {drift.length > 0 && (
          <Banner tone="blocking" title="Cambió la unidad de stock">
            {drift.map((d) => `${d.row.name}: era ${d.row.unit}, ahora ${d.unit ?? "no está en el catálogo"}`).join(" · ")}. Quítalo y vuelve a agregarlo para contar en la unidad actual.
          </Banner>
        )}
        <GatedButton label="Calcular contribución" reason={reason} busy={busy} busyLabel="Calculando…" onClick={() => void run()} />
      </div>
      {error && <Banner tone="blocking">{error}</Banner>}
      {report && (
        <div className={`kp-report${reportStale ? " kp-report--stale" : ""}`} aria-live="polite">
          {reportStale && <Banner tone="attention" title="Resultado desactualizado">Cambiaste datos después de calcular. Estas cifras son del cálculo anterior: vuelve a calcular.</Banner>}
          <dl className="kp-facts kp-facts--report">
            <div><dt>Ventas netas</dt><dd>{money(report.net_sales_clp)}</dd></div>
            <div><dt>Comisiones variables</dt><dd>{money(report.variable_fees_clp)}{report.variable_fees_incomplete ? <span className="kp-small kp-attention-text"> · incompletas</span> : null}</dd></div>
            <div><dt>Costo de reposición conocido</dt><dd>{money(report.known_replacement_cogs_clp)}</dd></div>
            <div><dt>Costo de reposición total</dt><dd><Value text={money(report.replacement_cogs_clp)} /></dd></div>
            <div><dt>Contribución</dt><dd className="kp-strong"><Value text={money(report.contribution_clp)} /></dd></div>
            <div><dt>Margen de contribución</dt><dd><Value text={percent(report.contribution_margin_pct)} /></dd></div>
            <div><dt>Después de costos fijos</dt><dd><Value text={money(report.after_fixed_costs_clp)} /></dd></div>
            <div><dt>Propinas excluidas</dt><dd className="kp-muted">{money(report.tips_excluded_clp)}</dd></div>
          </dl>
          <DepletionResults report={report} names={Object.fromEntries((ingredients ?? []).map((i) => [i.id, i.name]))} />
          {gaps.length > 0 ? (
            <details className="kp-card kp-gaps" open>
              <summary>Por qué falta ({(report.gaps ?? []).length})</summary>
              <ul>
                {gaps.map((g) => (
                  <li key={g.code}>
                    <strong>{g.label}</strong> <span className="kp-muted">· {g.count}</span>
                    {g.details.length > 0 && <span className="kp-small kp-muted"> — {g.details.slice(0, 3).join(" · ")}{g.count > 3 ? "…" : ""}</span>}
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <p className="kp-small">✓ Sin datos faltantes para este período.</p>
          )}
        </div>
      )}
    </div>
  );
}
