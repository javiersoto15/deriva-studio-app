"use client";
// Contribución › Inventario del período. Report-only: every value here travels in
// the contribution request and nothing is written to the stock ledger.
import { useCallback, useRef, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import {
  STOCK_FIELDS,
  countCandidates,
  countPlacement,
  depletionRows,
  editValue,
  gapsFor,
  historyCoversWindow,
  newStockRow,
  parseStockQuantity,
  pickCount,
  santiagoDate,
  staleSources,
  uncountedUsed,
  windowMovements,
  type StockDraftRow,
  type StockField,
} from "../../../../src/kitchen-purchasing/depletion";
import { dateLabel, momentLabel, quantity } from "../../../../src/kitchen-purchasing/format";
import type { ContributionReport, Ingredient } from "../../../../src/kitchen-purchasing/types";
import type { HistoryEntry } from "../../../../src/kitchen-stock/types";
import { IngredientPicker } from "./IngredientPicker";
import { Banner, Sheet, Value } from "./ui";

type HistoryState = {
  entries: HistoryEntry[];
  hasMore: boolean;
  next: number | null;
  loadedAt: string;
  loading: boolean;
  error: string;
};

const PLACEMENT: Record<ReturnType<typeof countPlacement>, string> = {
  before: "antes del inicio",
  start: "día de inicio",
  inside: "dentro del período",
  end: "día de cierre",
  after: "después del cierre",
};

/** Per-ingredient ledger history, loaded on demand and paged by revision. */
export function useStockHistory(api: PurchasingAPI) {
  const [byId, setByIdState] = useState<Record<string, HistoryState>>({});
  const latest = useRef<Record<string, HistoryState>>({});
  const setById = useCallback((fn: (s: Record<string, HistoryState>) => Record<string, HistoryState>) => {
    latest.current = fn(latest.current);
    setByIdState(latest.current);
  }, []);
  const inflight = useRef(new Set<string>());
  const load = useCallback(
    async (itemId: string, more = false) => {
      const key = itemId + (more ? ":more" : "");
      if (inflight.current.has(key)) return;
      inflight.current.add(key);
      setById((s) => ({ ...s, [itemId]: { ...(s[itemId] ?? { entries: [], hasMore: false, next: null, loadedAt: "" }), loading: true, error: "" } }));
      try {
        const before = more ? latest.current[itemId]?.next ?? undefined : undefined;
        if (more && before === undefined) {
          setById((s) => ({ ...s, [itemId]: { ...s[itemId]!, loading: false } }));
          return;
        }
        const page = await api.stockHistory(itemId, before);
        setById((s) => {
          const prev = more ? s[itemId]?.entries ?? [] : [];
          const seen = new Set(prev.map((e) => e.id));
          return {
            ...s,
            [itemId]: {
              entries: [...prev, ...page.entries.filter((e) => !seen.has(e.id))],
              hasMore: Boolean(page.has_more),
              next: page.next_before_revision ?? null,
              loadedAt: new Date().toISOString(),
              loading: false,
              error: "",
            },
          };
        });
      } catch (e) {
        setById((s) => ({ ...s, [itemId]: { ...(s[itemId] ?? { entries: [], hasMore: false, next: null, loadedAt: "" }), loading: false, error: errorMessage(e) } }));
      } finally {
        inflight.current.delete(key);
      }
    },
    [api, setById],
  );
  return { byId, load };
}

export function StockInputs({
  api,
  ingredients,
  rows,
  setRows,
  from,
  to,
  report,
  catalogError,
  onRetryCatalog,
}: {
  api: PurchasingAPI;
  ingredients: Ingredient[] | null;
  catalogError?: string;
  onRetryCatalog?: () => void;
  rows: StockDraftRow[];
  setRows: (fn: (rows: StockDraftRow[]) => StockDraftRow[]) => void;
  from: string;
  to: string;
  report: ContributionReport | null;
}) {
  const history = useStockHistory(api);
  const [picking, setPicking] = useState<{ itemId: string; field: "opening" | "closing" } | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState(false);
  const added = new Set(rows.map((r) => r.stock_item_id));
  const available = (ingredients ?? []).filter((i) => !added.has(i.id));
  const update = (id: string, fn: (r: StockDraftRow) => StockDraftRow) => setRows((rs) => rs.map((r) => (r.stock_item_id === id ? fn(r) : r)));
  const add = (i: Ingredient) => {
    const row = newStockRow(i);
    if (row) setRows((rs) => (rs.some((r) => r.stock_item_id === i.id) ? rs : [...rs, row]));
    setAdding(false);
  };
  const missing = report ? uncountedUsed(report).filter((id) => !added.has(id)) : [];
  const windowReady = Boolean(from && to && from <= to);

  return (
    <section className="kp-card kp-stock" aria-labelledby="kp-stock-title">
      <div className="kp-stock-head">
        <div>
          <h3 id="kp-stock-title">Inventario del período</h3>
          <p className="kp-small kp-muted">Opcional. Solo para este informe: no cambia el stock de cocina ni descuenta ventas.</p>
        </div>
        <p className="kp-stock-legend kp-small">
          <span><b>Vacío</b> = no sé</span>
          <span><b>0</b> = confirmado, nada</span>
        </p>
      </div>

      {missing.length > 0 && (
        <Banner tone="attention" title="Usados en recetas sin conteo">
          <span className="kp-chips-inline">
            {missing.map((id) => {
              const ing = ingredients?.find((i) => i.id === id);
              return ing?.unit ? (
                <button key={id} type="button" className="stock-button stock-button--outline kp-chip-button" onClick={() => add(ing)}>
                  + {ing.name}
                </button>
              ) : (
                <span key={id} className="kp-small">{ing?.name ?? id} (sin unidad de stock)</span>
              );
            })}
          </span>
        </Banner>
      )}

      {rows.length === 0 && <p className="kp-small kp-muted">Agrega los ingredientes que contaste para ver consumo observado, uso por receta y diferencia sin explicar.</p>}

      <ol className="kp-stock-rows">
        {rows.map((row) => {
          const h = history.byId[row.stock_item_id];
          const stale = windowReady ? staleSources(row, from, to) : [];
          const ev = h && windowReady ? windowMovements(h.entries, from, to) : null;
          const covers = h && windowReady ? historyCoversWindow(h.entries, h.hasMore, from) : false;
          return (
            <li key={row.stock_item_id} className="kp-stock-row">
              <header className="kp-stock-row-head">
                <strong>{row.name}</strong>
                <span className="kp-chip kp-chip--muted">en {row.unit}</span>
                <button type="button" className="stock-text-button" onClick={() => setRows((rs) => rs.filter((r) => r.stock_item_id !== row.stock_item_id))} aria-label={`Quitar ${row.name}`}>
                  Quitar
                </button>
              </header>
              <div className="kp-stock-fields">
                {STOCK_FIELDS.map((f) => {
                  const parsed = parseStockQuantity(row.values[f.key]);
                  const id = `kp-st-${row.stock_item_id}-${f.key}`;
                  const isCount = f.key === "opening" || f.key === "closing";
                  const source = isCount ? row.sources[f.key as "opening" | "closing"] : undefined;
                  return (
                    <div key={f.key} className={`kp-stock-field ${isCount ? "kp-stock-field--count" : ""}`}>
                      <label htmlFor={id}>{f.label}</label>
                      <div className="kp-stock-input">
                        <input
                          id={id}
                          className="kitchen-input kp-num"
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="sin dato"
                          aria-invalid={!parsed.ok}
                          aria-describedby={`${id}-note`}
                          value={row.values[f.key]}
                          onChange={(e) => update(row.stock_item_id, (r) => editValue(r, f.key as StockField, e.target.value))}
                        />
                      </div>
                      <p id={`${id}-note`} className="kp-small kp-stock-note">
                        {!parsed.ok ? (
                          <span className="kp-error-text">{parsed.message}</span>
                        ) : source ? (
                          <span className={stale.includes(f.key as "opening" | "closing") ? "kp-attention-text" : "kp-muted"}>
                            Conteo registrado {momentLabel(source.created_at)} · {source.actor}
                            {stale.includes(f.key as "opening" | "closing") ? " · las fechas cambiaron, revísalo" : ""}
                          </span>
                        ) : parsed.value === "0" ? (
                          <span className="kp-muted">Confirmado: nada</span>
                        ) : parsed.value === null ? (
                          <span className="kp-muted">{f.hint || " "}</span>
                        ) : (
                          <span className="kp-muted">= {quantity(parsed.value)} {row.unit}</span>
                        )}
                      </p>
                      {isCount && (
                        <button
                          type="button"
                          className="stock-text-button kp-stock-pick"
                          disabled={!windowReady}
                          onClick={() => {
                            setPicking({ itemId: row.stock_item_id, field: f.key as "opening" | "closing" });
                            if (!h) void history.load(row.stock_item_id);
                          }}
                        >
                          Elegir conteo del libro
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              <details
                className="kp-stock-evidence"
                open={Boolean(evidenceOpen[row.stock_item_id])}
                onToggle={(e) => {
                  const open = (e.currentTarget as HTMLDetailsElement).open;
                  setEvidenceOpen((s) => ({ ...s, [row.stock_item_id]: open }));
                  if (open && !h) void history.load(row.stock_item_id);
                }}
              >
                <summary>Movimientos del libro en el período</summary>
                {!windowReady ? (
                  <p className="kp-small kp-muted">Elige las fechas primero.</p>
                ) : !h || (h.loading && h.entries.length === 0) ? (
                  <p className="kp-small kp-muted" role="status">Leyendo historial…</p>
                ) : h.error ? (
                  <Banner tone="blocking" actions={<button className="stock-text-button" onClick={() => void history.load(row.stock_item_id)}>Reintentar</button>}>
                    No pudimos leer el historial. {h.error} Puedes escribir los totales a mano.
                  </Banner>
                ) : (
                  <div className="kp-evidence-body">
                    <p className="kp-small">
                      {dateLabel(from)} – {dateLabel(to)}: <b>+{quantity(ev!.added)} {row.unit}</b> en {ev!.addCount} {ev!.addCount === 1 ? "entrada" : "entradas"} · <b>−{quantity(ev!.subtracted)} {row.unit}</b> en {ev!.subtractCount} {ev!.subtractCount === 1 ? "salida" : "salidas"}
                    </p>
                    <p className="kp-small kp-muted">Fechas de registro, no siempre del hecho (una factura cargada tarde queda con la fecha en que se anotó). El libro solo anota sumar/restar con un motivo libre: no distingue recepción, merma ni traspaso. Úsalo para confirmar tus totales; no se suma solo.</p>
                    {!covers && (
                      <p className="kp-small kp-attention-text">
                        Historial incompleto: falta llegar a {dateLabel(from)}.{" "}
                        <button className="stock-text-button" disabled={h.loading} onClick={() => void history.load(row.stock_item_id, true)}>Cargar más</button>
                      </p>
                    )}
                    {ev!.entries.length > 0 && (
                      <ul className="kp-evidence-list">
                        {ev!.entries.map((e) => (
                          <li key={e.id}>
                            <span className="kp-num stock-mono">{e.mode === "add" ? "+" : "−"}{quantity(e.amount)}</span>
                            <span>{e.reason || <span className="kp-muted">sin motivo</span>}</span>
                            <span className="kp-small kp-muted">registrado {momentLabel(e.created_at)} · {e.actor}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="kp-small kp-muted">Historial leído {momentLabel(h.loadedAt)} · <button className="stock-text-button" disabled={h.loading} onClick={() => void history.load(row.stock_item_id)}>Actualizar</button></p>
                  </div>
                )}
              </details>
            </li>
          );
        })}
      </ol>

      {catalogError ? (
        <Banner tone="blocking" title="No se pudo cargar el catálogo de ingredientes" actions={<button type="button" className="stock-text-button" onClick={onRetryCatalog}>Reintentar</button>}>
          {catalogError} Las unidades no se pueden verificar hasta cargarlo.
        </Banner>
      ) : ingredients === null ? (
        <p className="kp-small kp-muted" role="status">Cargando ingredientes…</p>
      ) : adding ? (
        <div className="kp-stock-add">
          <IngredientPicker id="kp-stock-add" ingredients={available} onChange={add} label="Agregar ingrediente contado" />
          <button type="button" className="stock-text-button" onClick={() => setAdding(false)}>Cancelar</button>
        </div>
      ) : (
        <button type="button" className="stock-button stock-button--outline" onClick={() => setAdding(true)} disabled={available.length === 0}>
          + Ingrediente
        </button>
      )}

      {picking && (
        <CountSheet
          row={rows.find((r) => r.stock_item_id === picking.itemId)!}
          field={picking.field}
          state={history.byId[picking.itemId]}
          from={from}
          to={to}
          onMore={() => void history.load(picking.itemId, true)}
          onRefresh={() => void history.load(picking.itemId)}
          onPick={(e) => {
            update(picking.itemId, (r) => pickCount(r, picking.field, e, from, to));
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </section>
  );
}

function CountSheet({
  row,
  field,
  state,
  from,
  to,
  onPick,
  onMore,
  onRefresh,
  onClose,
}: {
  row: StockDraftRow;
  field: "opening" | "closing";
  state?: HistoryState;
  from: string;
  to: string;
  onPick: (e: HistoryEntry) => void;
  onMore: () => void;
  onRefresh: () => void;
  onClose: () => void;
}) {
  const counts = state ? countCandidates(state.entries) : [];
  const current = row.sources[field]?.revision;
  return (
    <Sheet title={`${field === "opening" ? "Conteo inicial" : "Conteo final"} · ${row.name}`} onClose={onClose} labelledBy="kp-count-title">
      <p className="kp-small kp-muted">
        Período {dateLabel(from)} – {dateLabel(to)} (hora de Santiago). Las horas son de registro en el libro. Elige el conteo físico que corresponde; no elegimos uno por ti.
      </p>
      {!state || (state.loading && state.entries.length === 0) ? (
        <p role="status" className="kp-muted">Leyendo historial…</p>
      ) : state.error ? (
        <Banner tone="blocking" actions={<button className="stock-text-button" onClick={onRefresh}>Reintentar</button>}>
          No pudimos leer el historial. {state.error}
        </Banner>
      ) : (
        <>
          {counts.length === 0 ? (
            <p className="kp-muted">No hay conteos en el historial cargado.</p>
          ) : (
            <ul className="kp-count-list" role="list">
              {counts.map((e) => {
                const place = countPlacement(e, from, to);
                const fits = field === "opening" ? place === "before" || place === "start" : place === "end" || place === "after";
                return (
                  <li key={e.id}>
                    <button type="button" className={`kp-count ${current === e.revision ? "kp-count--current" : ""}`} onClick={() => onPick(e)} aria-pressed={current === e.revision}>
                      <span className="kp-count-value">
                        {quantity(e.after)} <small>{row.unit}</small>
                      </span>
                      <span className="kp-count-meta">
                        registrado <b>{momentLabel(e.created_at)}</b> · {e.mode === "create" ? "alta" : "conteo"} · {e.actor}
                        {e.reason ? <span className="kp-muted"> · {e.reason}</span> : null}
                      </span>
                      <span className={`kp-count-place ${fits ? "" : "kp-attention-text"}`}>{PLACEMENT[place]} ({dateLabel(santiagoDate(e.created_at))})</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {state.hasMore && (
            <button type="button" className="stock-button stock-button--outline" disabled={state.loading} onClick={onMore}>
              {state.loading ? "Cargando…" : "Cargar conteos anteriores"}
            </button>
          )}
          <p className="kp-small kp-muted">Historial leído {momentLabel(state.loadedAt)} · <button className="stock-text-button" disabled={state.loading} onClick={onRefresh}>Actualizar</button></p>
        </>
      )}
    </Sheet>
  );
}

const METRICS = [
  { key: "observed", label: "Observado" },
  { key: "known_recipe_usage", label: "Uso por receta" },
  { key: "expected", label: "Esperado" },
  { key: "unexplained", label: "Sin explicar" },
  { key: "observed_per_service_day", label: "Observado por día" },
  { key: "days_of_cover", label: "Días de cobertura" },
] as const;

export function DepletionResults({ report, names }: { report: ContributionReport; names: Record<string, string> }) {
  const rows = depletionRows(report);
  if (rows.length === 0) return null;
  return (
    <section className="kp-card kp-depletion" aria-labelledby="kp-depl-title">
      <h3 id="kp-depl-title">Consumo por ingrediente</h3>
      <p className="kp-small kp-muted">Calculado por el servidor con tus conteos, las recetas vigentes y las ventas revisadas. “sin dato” = falta información, no cero.</p>
      <div className="kp-table-wrap">
        <table className="kp-table kp-depl-table">
          <thead>
            <tr>
              <th>Ingrediente</th>
              {METRICS.map((m) => (
                <th key={m.key} className="kp-num">{m.label}</th>
              ))}
              <th>Qué falta</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const gaps = gapsFor(report, d.stock_item_id);
              const negative = d.unexplained !== null && Number(d.unexplained) < 0;
              return (
                <tr key={d.stock_item_id}>
                  <td className="kp-depl-name">
                    <strong>{names[d.stock_item_id] ?? d.stock_item_id}</strong> <span className="kp-small kp-muted">en {d.unit}</span>
                  </td>
                  {METRICS.map((m) => {
                    const v = d[m.key];
                    const text = m.key === "days_of_cover" ? (v === null ? "sin dato" : `${quantity(v)} días`) : v === null ? "sin dato" : `${quantity(v)} ${d.unit}`;
                    return (
                      <td key={m.key} className={`kp-num ${m.key === "unexplained" ? "kp-strong" : ""} ${m.key === "unexplained" && v !== null && v !== "0" ? (negative ? "kp-attention-text" : "kp-error-text") : ""}`} data-label={m.label}>
                        <Value text={text} />
                      </td>
                    );
                  })}
                  <td data-label="Qué falta">
                    {gaps.length === 0 ? (
                      <span className="kp-small kp-muted">—</span>
                    ) : (
                      <ul className="kp-depl-gaps">
                        {gaps.map((g) => (
                          <li key={g.code + (g.detail ?? "")} className="kp-small">
                            {g.label}
                            {g.code === "recipe_stock_unit_conflict" && g.detail ? ` (stock en ${d.unit}, receta en ${g.detail})` : ""}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
