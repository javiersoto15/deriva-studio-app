"use client";
import { useEffect, useMemo, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { GAP_LABELS, errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { dateLabel, money, momentLabel, parseCLP, percent } from "../../../../src/kitchen-purchasing/format";
import { isReviewed } from "../../../../src/kitchen-purchasing/sales";
import type { ContributionGap, ContributionReport, SalesImport } from "../../../../src/kitchen-purchasing/types";
import { Banner, Field, GatedButton, Loading, Value } from "./ui";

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

export function ContributionView({ api, importId }: { api: PurchasingAPI; importId?: string }) {
  const [imports, setImports] = useState<SalesImport[] | null>(null);
  const [selected, setSelected] = useState(importId ?? "");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [days, setDays] = useState("");
  const [fixed, setFixed] = useState("");
  const [report, setReport] = useState<ContributionReport | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.listSalesImports().then((r) => setImports(r.imports)).catch((e) => { setImports([]); setError(errorMessage(e)); });
  }, [api]);
  const imp = useMemo(() => imports?.find((i) => i.id === selected), [imports, selected]);
  useEffect(() => {
    if (!imp) return;
    setFrom(imp.from);
    setTo(imp.to);
    setReport(null);
  }, [imp]);

  const dayCount = Number(days);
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
              : undefined;

  async function run() {
    if (!imp) return;
    setBusy(true);
    setError("");
    try {
      setReport(
        await api.contribution({
          sales_import_id: imp.id,
          from,
          to,
          service_days: dayCount,
          ...(fixedValue !== null ? { fixed_cost_allocation_clp: fixedValue } : {}),
        }),
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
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
        <GatedButton label="Calcular contribución" reason={reason} busy={busy} busyLabel="Calculando…" onClick={() => void run()} />
      </div>
      {error && <Banner tone="blocking">{error}</Banner>}
      {report && (
        <div className="kp-report" aria-live="polite">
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
