"use client";
// Costos de carta — read-only. Every cost comes from /admin/kitchen-costs/*;
// this view only arranges it. Unknown never renders as 0 (design doc §3).
import { useEffect, useMemo, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import {
  categoriesIn,
  categoryLabel,
  costCell,
  coverageChip,
  dayIndex,
  eventDay,
  eventDelta,
  filterItems,
  foodCostCell,
  historyRows,
  historySummary,
  lastChangeText,
  NO_EFFECT_COPY,
  RANGES,
  rangeFor,
  stepSeries,
  type ChangeText,
  type CoverageFilter,
  type RangeId,
  type StepPoint,
} from "../../../../src/kitchen-purchasing/costs";
import { santiagoDay } from "../../../../src/lib/santiago";
import { dateLabel, money, percent, portionQuantity, unitMoney } from "../../../../src/kitchen-purchasing/format";
import type {
  CostBasis,
  CostTimeline,
  CostTimelineEvent,
  Ingredient,
  Invoice,
  MenuCostItem,
  MenuCostSnapshot,
  MenuItemOption,
  PortionPreview,
} from "../../../../src/kitchen-purchasing/types";
import { Banner, Chip, Loading, Value } from "./ui";

type Props = {
  api: PurchasingAPI;
  dish?: string;
  dishView?: "historial";
  onRoute: (dish?: string, view?: "historial") => void;
  onOpenInvoice: (id: string) => void;
  onRecipes: () => void;
  onInvoices: () => void;
};

export function CostsView({ api, dish, dishView, onRoute, onOpenInvoice, onRecipes, onInvoices }: Props) {
  const today = santiagoDay();
  const [serviceDate, setServiceDate] = useState(today);
  const [snapshot, setSnapshot] = useState<MenuCostSnapshot | null>(null);
  const [error, setError] = useState("");
  const [fallback, setFallback] = useState<MenuItemOption[] | null>(null);
  const [ingredients, setIngredients] = useState<Map<string, Ingredient>>(new Map());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    api
      .ingredients()
      .then((list) => setIngredients(new Map(list.map((i) => [i.id, i]))))
      .catch(() => setIngredients(new Map()));
  }, [api]);

  useEffect(() => {
    let live = true;
    setSnapshot(null);
    setError("");
    setFallback(null);
    api
      .costsMenu({ service_date: serviceDate })
      .then((s) => live && setSnapshot(s))
      .catch((e) => {
        if (!live) return;
        setError(errorMessage(e));
        // Errors are not data states: keep the carta visible as "sin leer".
        api.menuItems().then((m) => live && setFallback(m)).catch(() => live && setFallback([]));
      });
    return () => {
      live = false;
    };
  }, [api, serviceDate, attempt]);

  const item = dish ? snapshot?.items.find((i) => i.menu_item_id === dish) : undefined;

  if (dish) {
    if (!snapshot && !error) return <Loading label="Cargando costo del plato…" />;
    if (!item)
      return (
        <div className="kp-costs">
          <BackLink onClick={() => onRoute()} />
          <Banner tone={error ? "blocking" : "attention"} title={error ? "Costos sin leer" : "Plato no encontrado"}>
            {error || "Este plato no está activo en la carta para la fecha elegida."}
          </Banner>
        </div>
      );
    return (
      <DishDetail
        api={api}
        item={item}
        serviceDate={serviceDate}
        today={today}
        view={dishView}
        ingredients={ingredients}
        onRoute={onRoute}
        onOpenInvoice={onOpenInvoice}
        onInvoices={onInvoices}
      />
    );
  }

  return (
    <CostsList
      snapshot={snapshot}
      error={error}
      fallback={fallback}
      serviceDate={serviceDate}
      today={today}
      ingredients={ingredients}
      onDate={setServiceDate}
      onRetry={() => setAttempt((n) => n + 1)}
      onOpen={(id) => onRoute(id)}
      onRecipes={onRecipes}
      onInvoices={onInvoices}
    />
  );
}

// ---------- C1 · list ----------

const COVERAGE_OPTIONS: { id: CoverageFilter; label: string }[] = [
  { id: "all", label: "Cobertura: todas" },
  { id: "pending", label: "Por resolver" },
  { id: "costed", label: "Con costo" },
  { id: "missing_prices", label: "Falta precio" },
  { id: "no_recipe", label: "Sin receta" },
  { id: "outside_kitchen", label: "Fuera de cocina" },
];

function CostsList({
  snapshot,
  error,
  fallback,
  serviceDate,
  today,
  ingredients,
  onDate,
  onRetry,
  onOpen,
  onRecipes,
  onInvoices,
}: {
  snapshot: MenuCostSnapshot | null;
  error: string;
  fallback: MenuItemOption[] | null;
  serviceDate: string;
  today: string;
  ingredients: Map<string, Ingredient>;
  onDate: (d: string) => void;
  onRetry: () => void;
  onOpen: (id: string) => void;
  onRecipes: () => void;
  onInvoices: () => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [coverage, setCoverage] = useState<CoverageFilter>("all");
  const items = snapshot?.items ?? [];
  const rows = useMemo(() => filterItems(items, { query, category, coverage }), [items, query, category, coverage]);
  const categories = useMemo(() => categoriesIn(items), [items]);
  const t = snapshot?.totals;
  const missingNames = (ids: string[]) => ids.map((id) => ingredients.get(id)?.name ?? "insumo sin nombre");

  return (
    <div className="kp-costs">
      <div className="kp-costs-head">
        <div className="kp-costs-title">
          <h2 className="kp-display">
            Costos de carta{" "}
            {t && <span className="kp-display-aside">{t.active} platos activos</span>}
          </h2>
          <p className="kp-small kp-muted">
            Costo por porción con la receta vigente y la última factura aprobada de cada insumo. Precio neto = precio de carta sin IVA.
            Unidades vendidas y márgenes están en Contribución.
          </p>
        </div>
        <label className="kp-costs-date">
          <span className="kp-small kp-muted">Costo al</span>
          <input type="date" value={serviceDate} max={today} onChange={(e) => e.target.value && onDate(e.target.value)} />
        </label>
      </div>

      {t ? (
        <div className="kp-costs-strip" role="group" aria-label="Cobertura de costos">
          <StripCell n={t.costed} label="Con costo" note="todos los insumos con precio aprobado" active={coverage === "costed"} onClick={() => setCoverage(coverage === "costed" ? "all" : "costed")} />
          <StripCell n={t.missing_prices} label="Falta precio" note="receta lista · insumos sin factura aprobada" tone="blocking" active={coverage === "missing_prices"} onClick={() => setCoverage(coverage === "missing_prices" ? "all" : "missing_prices")} />
          <StripCell n={t.no_recipe} label="Sin receta" note="plato de cocina sin receta guardada" tone="attention" active={coverage === "no_recipe"} onClick={() => setCoverage(coverage === "no_recipe" ? "all" : "no_recipe")} />
          <StripCell n={t.outside_kitchen} label="Fuera de cocina" note="barra · no se costea aquí" active={coverage === "outside_kitchen"} onClick={() => setCoverage(coverage === "outside_kitchen" ? "all" : "outside_kitchen")} />
        </div>
      ) : null}

      {error && (
        <Banner
          tone="blocking"
          title="No pudimos leer los costos"
          actions={
            <button type="button" className="stock-button stock-button--outline" onClick={onRetry}>
              Reintentar
            </button>
          }
        >
          {error} La carta se muestra igual, pero ningún costo se leyó: «sin leer» no significa sin receta ni sin precio.
        </Banner>
      )}

      {snapshot && (
        <div className="kp-costs-filters">
          <input
            type="search"
            className="kp-costs-search"
            placeholder="Buscar plato…"
            aria-label="Buscar plato"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="kp-filters kp-costs-cats" role="group" aria-label="Categoría">
            <button type="button" className="kp-filter" aria-pressed={category === ""} onClick={() => setCategory("")}>
              Todas
            </button>
            {categories.map((c) => (
              <button key={c} type="button" className="kp-filter" aria-pressed={category === c} onClick={() => setCategory(category === c ? "" : c)}>
                {categoryLabel(c)}
              </button>
            ))}
          </div>
          <select className="kp-costs-select" aria-label="Cobertura" value={coverage} onChange={(e) => setCoverage(e.target.value as CoverageFilter)}>
            {COVERAGE_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="kp-small kp-muted kp-costs-order">Orden: falta acción primero</span>
        </div>
      )}

      {!snapshot && !error && <SkeletonRows />}

      {snapshot && rows.length === 0 && <p className="kp-empty">Ningún plato coincide con estos filtros.</p>}

      {(snapshot && rows.length > 0) || (error && fallback && fallback.length > 0) ? (
        <div className="kp-table-wrap">
          <table className="kp-table kp-costs-table">
            <caption className="stock-visually-hidden">Costo por porción de cada plato activo</caption>
            <thead>
              <tr>
                <th scope="col">Plato</th>
                <th scope="col">Categoría</th>
                <th scope="col" className="kp-num">Costo porción</th>
                <th scope="col" className="kp-num">Precio neto</th>
                <th scope="col" className="kp-num">Costo %</th>
                <th scope="col" className="kp-num">Última aprobación</th>
                <th scope="col">Cobertura</th>
              </tr>
            </thead>
            <tbody>
              {snapshot
                ? rows.map((i) => (
                    <CostRow key={i.menu_item_id} item={i} missing={missingNames(i.missing_stock_item_ids)} moved={missingNames(i.last_change?.moved_stock_item_ids ?? [])} onOpen={onOpen} onRecipes={onRecipes} onInvoices={onInvoices} />
                  ))
                : fallback!.map((m) => (
                    <tr key={m.id} className="kp-costs-row">
                      <td data-label="Plato"><span className="kp-costs-dish">{m.name}</span></td>
                      <td data-label="Categoría">{m.section ?? "—"}</td>
                      <td className="kp-num kp-unknown" data-label="Costo porción">sin leer</td>
                      <td className="kp-num kp-unknown" data-label="Precio neto">sin leer</td>
                      <td className="kp-num kp-unknown" data-label="Costo %">sin leer</td>
                      <td className="kp-num kp-unknown" data-label="Última aprobación">sin leer</td>
                      <td data-label="Cobertura"><span className="kp-unknown">sin leer</span></td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {snapshot && (
        <div className="kp-costs-foot">
          <p className="kp-small kp-muted">
            «sin dato» nunca es $0: el costo aparece solo cuando todos los insumos de la receta tienen precio aprobado. «sin efecto · $0» siempre dice por qué. «sin comparación» = primer costo.
            Última aprobación = día de aprobación (Santiago).
          </p>
          <p className="kp-small kp-muted">
            Mostrando {rows.length} de {items.length}
          </p>
        </div>
      )}
    </div>
  );
}

function StripCell({ n, label, note, tone, active, onClick }: { n: number; label: string; note: string; tone?: "blocking" | "attention"; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`kp-costs-cell${tone ? ` kp-costs-cell--${tone}` : ""}`} aria-pressed={active} onClick={onClick}>
      <span className="kp-costs-cell-label">{label}</span>
      <span className="kp-costs-cell-value">
        <span className="kp-costs-cell-n">{n}</span>
        <span className="kp-small kp-muted">{note}</span>
      </span>
    </button>
  );
}

function CostRow({
  item,
  missing,
  moved,
  onOpen,
  onRecipes,
  onInvoices,
}: {
  item: MenuCostItem;
  missing: string[];
  moved: string[];
  onOpen: (id: string) => void;
  onRecipes: () => void;
  onInvoices: () => void;
}) {
  const change = lastChangeText(item.last_change);
  const outside = item.coverage === "outside_kitchen";
  const sub = outside
    ? "barra · stock de barra"
    : item.recipe
      ? `receta v${item.recipe.version} · desde ${dateLabel(item.recipe.effective_from)}`
      : "sin receta guardada";
  const detail = [change.detail, moved.length && item.last_change?.kind !== "no_effect" ? moved.join(", ").toLowerCase() : ""].filter(Boolean).join(" · ");
  return (
    <tr className={`kp-costs-row${outside ? " kp-costs-row--muted" : ""}`}>
      <td data-label="Plato">
        {outside ? (
          <span className="kp-costs-dish">{item.name}</span>
        ) : (
          <button type="button" className="kp-costs-dish kp-link-button" onClick={() => onOpen(item.menu_item_id)}>
            {item.name}
          </button>
        )}
        <span className="kp-mono-sub">{sub}</span>
      </td>
      <td data-label="Categoría">{categoryLabel(item.category_id)}</td>
      <td className="kp-num" data-label="Costo porción">
        <CostValue text={costCell(item)} strong={item.coverage === "costed"} />
      </td>
      <td className="kp-num" data-label="Precio neto">{money(item.net_price_clp)}</td>
      <td className="kp-num" data-label="Costo %">{foodCostCell(item)}</td>
      <td className="kp-num" data-label="Última aprobación">
        {outside ? "—" : <ChangeCell change={change} detail={detail} />}
      </td>
      <td data-label="Cobertura">
        <span className="kp-costs-cover">
          <Chip chip={coverageChip(item)} />
          {item.coverage === "costed" && (
            <button type="button" className="stock-text-button" onClick={() => onOpen(item.menu_item_id)}>
              Ver desglose
            </button>
          )}
          {item.coverage === "missing_prices" && (
            <button type="button" className="stock-text-button" onClick={onInvoices} title="Revisar o subir la factura de estos insumos">
              {missing.join(", ") || "Ver insumos"}
            </button>
          )}
          {item.coverage === "no_recipe" && (
            <button type="button" className="stock-text-button" onClick={onRecipes}>
              Crear receta
            </button>
          )}
        </span>
        {item.pending_invoice_ids.length > 0 && (
          <span className="kp-small kp-attention-text kp-block">
            {item.pending_invoice_ids.length === 1 ? "1 factura pendiente" : `${item.pending_invoice_ids.length} facturas pendientes`} · no cambia el costo hasta aprobarse
          </span>
        )}
      </td>
    </tr>
  );
}

function CostValue({ text, strong }: { text: string; strong?: boolean }) {
  if (text === "sin dato" || text === "no aplica") return <span className="kp-unknown">{text}</span>;
  return <span className={strong ? "kp-strong" : ""}>{text}</span>;
}

function ChangeCell({ change, detail }: { change: ChangeText; detail?: string }) {
  const tone = change.tone === "up" ? "kp-up" : change.tone === "down" ? "kp-down" : change.tone === "muted" ? "kp-muted" : "";
  return (
    <span className="kp-change">
      <span className={tone}>{change.main}</span>
      {detail ? <span className="kp-mono-sub">{detail}</span> : null}
    </span>
  );
}

function SkeletonRows() {
  return (
    <div className="kp-costs-skeleton" role="status" aria-label="Cargando costos">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="kp-costs-skeleton-row">
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="stock-text-button kp-costs-back" onClick={onClick}>
      ← Costos de carta
    </button>
  );
}

// ---------- C2 / C3 · dish ----------

function DishDetail({
  api,
  item,
  serviceDate,
  today,
  view,
  ingredients,
  onRoute,
  onOpenInvoice,
  onInvoices,
}: {
  api: PurchasingAPI;
  item: MenuCostItem;
  serviceDate: string;
  today: string;
  view?: "historial";
  ingredients: Map<string, Ingredient>;
  onRoute: (dish?: string, view?: "historial") => void;
  onOpenInvoice: (id: string) => void;
  onInvoices: () => void;
}) {
  const r = item.recipe;
  const meta = [
    r ? `receta v${r.version}` : "sin receta guardada",
    r ? `vigente desde ${dateLabel(r.effective_from)}` : "",
    r ? `rinde ${portionQuantity(r.yield_portions, "")} porciones` : "",
    `costo al ${dateLabel(serviceDate)}`,
  ].filter(Boolean);
  return (
    <div className="kp-costs">
      <BackLink onClick={() => onRoute()} />
      <div className="kp-costs-dish-head">
        <div>
          <h2 className="kp-display">
            {item.name} <span className="kp-display-aside">{categoryLabel(item.category_id)}</span>
          </h2>
          <p className="kp-mono-sub">{meta.join(" · ")}</p>
        </div>
        <div className="kp-costs-seg" role="tablist" aria-label="Vista del plato">
          <button type="button" role="tab" aria-selected={view !== "historial"} onClick={() => onRoute(item.menu_item_id)}>
            Desglose
          </button>
          <button type="button" role="tab" aria-selected={view === "historial"} onClick={() => onRoute(item.menu_item_id, "historial")}>
            Historial de costo
          </button>
        </div>
      </div>
      {view === "historial" ? (
        <History api={api} item={item} today={today} onOpenInvoice={onOpenInvoice} />
      ) : (
        <Breakdown
          api={api}
          item={item}
          serviceDate={serviceDate}
          ingredients={ingredients}
          onOpenInvoice={onOpenInvoice}
          onInvoices={onInvoices}
          onHistory={() => onRoute(item.menu_item_id, "historial")}
        />
      )}
    </div>
  );
}

function Breakdown({
  api,
  item,
  serviceDate,
  ingredients,
  onOpenInvoice,
  onInvoices,
  onHistory,
}: {
  api: PurchasingAPI;
  item: MenuCostItem;
  serviceDate: string;
  ingredients: Map<string, Ingredient>;
  onOpenInvoice: (id: string) => void;
  onInvoices: () => void;
  onHistory: () => void;
}) {
  const [preview, setPreview] = useState<PortionPreview | null>(null);
  const [invoices, setInvoices] = useState<Map<string, Invoice>>(new Map());
  const [error, setError] = useState("");
  const recipeId = item.recipe?.id;

  useEffect(() => {
    if (!recipeId) return;
    let live = true;
    setPreview(null);
    setError("");
    api
      .portionPreview({ service_date: serviceDate, recipe_id: recipeId })
      .then(async (p) => {
        if (!live) return;
        setPreview(p);
        // The preview carries invoice ids only; folio, supplier and issue date
        // come from each invoice (one read per distinct invoice).
        const ids = [...new Set(p.ingredients.map((l) => l.invoice_id).filter((x): x is string => !!x))];
        const got = await Promise.allSettled(ids.map((id) => api.getInvoice(id)));
        if (!live) return;
        const map = new Map<string, Invoice>();
        got.forEach((g, i) => g.status === "fulfilled" && map.set(ids[i], g.value));
        setInvoices(map);
      })
      .catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [api, recipeId, serviceDate]);

  if (item.coverage === "outside_kitchen")
    return <p className="kp-empty">Este producto se prepara en barra. Su costo no se calcula con recetas de cocina.</p>;
  if (!recipeId)
    return <p className="kp-empty">Este plato aún no tiene receta guardada. Créala en «Recetas y porción» para calcular su costo.</p>;

  const missing = new Set(item.missing_stock_item_ids);
  const change = item.last_change;
  const changeText = lastChangeText(change);
  const movedNames = (change?.moved_stock_item_ids ?? []).map((id) => ingredients.get(id)?.name ?? "insumo");

  return (
    <div className="kp-costs-breakdown">
      <div className="kp-costs-panel">
        {error && <Banner tone="blocking" title="No pudimos leer el desglose">{error}</Banner>}
        {!preview && !error && <Loading label="Cargando insumos…" />}
        {preview && (
          <div className="kp-table-wrap">
            <table className="kp-table kp-costs-lines">
              <caption className="stock-visually-hidden">Insumos de {item.name} por porción</caption>
              <thead>
                <tr>
                  <th scope="col">Insumo</th>
                  <th scope="col">Unidad</th>
                  <th scope="col" className="kp-num">Por porción</th>
                  <th scope="col" className="kp-num">Costo unit.</th>
                  <th scope="col">Proveedor · factura</th>
                  <th scope="col" className="kp-num">Costo porción</th>
                </tr>
              </thead>
              <tbody>
                {preview.ingredients.map((l, i) => {
                  const ing = l.stock_item_id ? ingredients.get(l.stock_item_id) : undefined;
                  const inv = l.invoice_id ? invoices.get(l.invoice_id) : undefined;
                  const isMissing = (l.stock_item_id && missing.has(l.stock_item_id)) || !l.unit_cost_clp;
                  return (
                    <tr key={`${l.stock_item_id}-${i}`} className={isMissing ? "kp-costs-line--missing" : ""}>
                      <td data-label="Insumo" className="kp-strong">{ing?.name ?? "insumo sin nombre"}</td>
                      <td data-label="Unidad">{l.unit ?? "—"}</td>
                      <td className="kp-num" data-label="Por porción">{portionQuantity(l.quantity_per_portion, l.unit)}</td>
                      <td className="kp-num" data-label="Costo unit.">
                        {isMissing ? <span className="kp-up">sin precio</span> : `${unitMoney(l.unit_cost_clp)}/${l.unit ?? "un"}`}
                      </td>
                      <td data-label="Proveedor · factura">
                        {isMissing ? (
                          <button type="button" className="stock-text-button" onClick={onInvoices}>
                            Sin factura aprobada · revisar facturas
                          </button>
                        ) : l.invoice_id ? (
                          <span>
                            {inv ? inv.header.supplier_name : ""}{" "}
                            <button type="button" className="stock-text-button kp-mono-link" onClick={() => onOpenInvoice(l.invoice_id!)}>
                              {inv ? `F ${inv.header.folio} · ${dateLabel(inv.header.issue_date)}` : "Ver factura"}
                            </button>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="kp-num" data-label="Costo porción">
                        <Value text={money(l.portion_cost_clp)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="kp-costs-lines-foot">
              <span className="kp-small kp-muted">
                {preview.portion_cost_clp === null
                  ? "No sumamos solo los insumos con precio: un total parcial parecería un costo real."
                  : `${preview.ingredients.length} insumos · costo de reposición aprobado · unidad = unidad de Stock de cocina`}
              </span>
              <span className="kp-costs-lines-total">
                <span>Costo por porción</span>
                <CostValue text={money(preview.portion_cost_clp)} strong />
              </span>
            </div>
          </div>
        )}
      </div>

      <aside className="kp-costs-summary">
        <div className="kp-costs-summary-row kp-costs-summary-row--hero">
          <span className="kp-strong">Costo por porción</span>
          <span className="kp-display-num">
            <CostValue text={costCell(item)} />
          </span>
        </div>
        <div className="kp-costs-summary-row">
          <span>Precio neto</span>
          <span className="kp-num">{money(item.net_price_clp)}</span>
        </div>
        <p className="kp-small kp-muted">Precio de carta {money(item.price_clp)} con IVA · fuente: carta</p>
        <div className="kp-costs-summary-row">
          <span>Costo %</span>
          <span className="kp-num kp-strong">{foodCostCell(item)}</span>
        </div>
        <p className="kp-small kp-muted">Costo de reposición con la última factura aprobada de cada insumo. No incluye comisión ni ventas; eso vive en Contribución.</p>
        <div className="kp-costs-last">
          <p className="kp-label">Última aprobación</p>
          {change ? (
            <>
              <div className="kp-costs-summary-row">
                <span>
                  {money(change.previous_cost_clp)} → {money(change.new_cost_clp)}
                </span>
                <ChangeCell change={changeText} />
              </div>
              {change.kind === "no_effect" && change.no_effect_reason ? (
                <p className="kp-small">Sin efecto: {NO_EFFECT_COPY[change.no_effect_reason]}.</p>
              ) : movedNames.length ? (
                <p className="kp-small">Cambió el precio de {movedNames.join(", ").toLowerCase()}.</p>
              ) : null}
              <p className="kp-mono-sub">
                emitida {dateLabel(change.issue_date)} · aprobada {dateLabel(change.approved_at)}
              </p>
            </>
          ) : (
            <p className="kp-small kp-muted">sin comparación · aún no hay una aprobación que mueva este costo</p>
          )}
          <button type="button" className="stock-button stock-button--outline kp-costs-history-cta" onClick={onHistory}>
            Ver historial de costo
          </button>
        </div>
      </aside>
    </div>
  );
}

// ---------- C3 · history ----------

function History({ api, item, today, onOpenInvoice }: { api: PurchasingAPI; item: MenuCostItem; today: string; onOpenInvoice: (id: string) => void }) {
  const [basis, setBasis] = useState<CostBasis>("fixed");
  const [range, setRange] = useState<RangeId>("90");
  const [timeline, setTimeline] = useState<CostTimeline | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    const { from, to } = rangeFor(range, today);
    setTimeline(null);
    setError("");
    api
      .costTimeline(item.menu_item_id, from, to, basis)
      .then((t) => live && setTimeline(t))
      .catch((e) => live && setError(errorMessage(e)));
    return () => {
      live = false;
    };
  }, [api, item.menu_item_id, basis, range, today]);

  const version = item.recipe ? `v${item.recipe.version}` : "";
  const summary = timeline ? historySummary(timeline) : null;

  return (
    <div className="kp-costs-history">
      <div className="kp-costs-controls">
        <div className="kp-costs-control">
          <span className="kp-label">Base</span>
          <div className="kp-costs-seg kp-costs-seg--small">
            <button type="button" aria-pressed={basis === "fixed"} onClick={() => setBasis("fixed")}>
              Receta {version} fija
            </button>
            <button type="button" aria-pressed={basis === "historical"} onClick={() => setBasis("historical")}>
              Receta de cada fecha
            </button>
          </div>
        </div>
        <div className="kp-costs-control">
          <span className="kp-label">Rango</span>
          <div className="kp-filters">
            {RANGES.map((r) => (
              <button key={r.id} type="button" className="kp-filter" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <p className="kp-small kp-muted kp-costs-axis-note">
          Eje: día de <strong>aprobación</strong> (Santiago). Cada punto es el costo de ese día con lo aprobado hasta su cierre; no se reescribe. Emisión de la factura en la tabla.
        </p>
      </div>

      {error && <Banner tone="blocking" title="No pudimos leer el historial">{error}</Banner>}
      {!timeline && !error && <Loading label="Cargando historial…" />}

      {timeline && summary && (
        <>
          <div className="kp-costs-strip kp-costs-strip--stats">
            <Stat label="Hoy" value={money(summary.today)} note={summary.todaySince ? `desde ${dateLabel(summary.todaySince)}` : "sin costo completo"} />
            <Stat label="Más bajo" value={money(summary.low?.cost)} note={summary.low ? dateLabel(summary.low.day) : "—"} />
            <Stat label="Más alto" value={money(summary.high?.cost)} note={summary.high ? dateLabel(summary.high.day) : "—"} />
            <Stat
              label="En el rango"
              value={summary.change === null ? "sin comparación" : signedMoney(summary.change, summary.first)}
              tone={summary.change && summary.change > 0 ? "up" : summary.change && summary.change < 0 ? "down" : undefined}
              note={`${summary.first !== null ? `primer costo ${money(summary.first)} → hoy · ` : ""}${summary.approvals} aprobaciones${summary.noEffect ? ` (${summary.noEffect} sin efecto)` : ""}${summary.pending ? ` · ${summary.pending} pendiente${summary.pending > 1 ? "s" : ""}` : ""}`}
            />
          </div>

          <div className="kp-costs-chart">
            <div className="kp-costs-chart-head">
              <span className="kp-label">
                Costo por porción · CLP{basis === "fixed" && version ? ` · receta ${version}` : " · receta de cada fecha"}
              </span>
              <span className="kp-costs-legend kp-small">
                <span className="kp-legend-line" /> costo oficial <span className="kp-legend-gap" /> sin dato (no es $0) <span className="kp-legend-pending" /> factura pendiente
              </span>
            </div>
            <StepChart timeline={timeline} compact={false} />
            <StepChart timeline={timeline} compact />
          </div>

          <HistoryTable timeline={timeline} onOpenInvoice={onOpenInvoice} />
          <HistorySentences timeline={timeline} />
        </>
      )}
    </div>
  );
}

function signedMoney(n: number, first: number | null): string {
  const pct = first ? ` · ${n > 0 ? "+" : n < 0 ? "−" : ""}${percent(String(Math.round((Math.abs(n) / first) * 1000) / 10))}` : "";
  return (n > 0 ? "+" : "") + money(n) + pct;
}

function Stat({ label, value, note, tone }: { label: string; value: string; note: string; tone?: "up" | "down" }) {
  return (
    <div className="kp-costs-cell kp-costs-cell--static">
      <span className="kp-costs-cell-label">{label}</span>
      <span className={`kp-display-num${tone ? ` kp-${tone}` : ""}${value === "sin dato" || value === "sin comparación" ? " kp-unknown" : ""}`}>{value}</span>
      <span className="kp-mono-sub">{note}</span>
    </div>
  );
}

function StepChart({ timeline, compact }: { timeline: CostTimeline; compact: boolean }) {
  const W = compact ? 340 : 1000;
  const H = compact ? 140 : 260;
  const pad = compact ? { l: 8, r: 8, t: 14, b: 22 } : { l: 64, r: 16, t: 24, b: 30 };
  const series = stepSeries(timeline);
  const span = Math.max(1, dayIndex(timeline.from, timeline.to));
  const known = series.filter((p) => p.cost !== null).map((p) => p.cost as number);
  const lo = known.length ? Math.min(...known) : 0;
  const hi = known.length ? Math.max(...known) : 1;
  const margin = Math.max(1, (hi - lo) * 0.25 || hi * 0.03);
  const y0 = lo - margin;
  const y1 = hi + margin;
  const x = (day: string) => pad.l + (Math.min(span, Math.max(0, dayIndex(timeline.from, day))) / span) * (W - pad.l - pad.r);
  const y = (c: number) => pad.t + (1 - (c - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  const xEnd = W - pad.r;

  // Segments: hold each known cost until the next point; null = gap box.
  const lines: string[] = [];
  const gaps: { x1: number; x2: number }[] = [];
  series.forEach((p: StepPoint, i) => {
    const x1 = x(p.day);
    const x2 = i + 1 < series.length ? x(series[i + 1].day) : xEnd;
    if (p.cost === null) {
      gaps.push({ x1, x2 });
      return;
    }
    const next = series[i + 1];
    let d = `M${x1},${y(p.cost)} H${x2}`;
    if (next && next.cost !== null) d += ` V${y(next.cost)}`;
    lines.push(d);
  });

  const marks = timeline.events.filter((e) => e.type !== "gap");
  const yTicks = known.length ? [lo, (lo + hi) / 2, hi].filter((v, i, a) => a.indexOf(v) === i) : [];
  const xTicks = compact ? [timeline.from, timeline.to] : [0, 1, 2, 3].map((k) => addDaysLocal(timeline.from, Math.round((span * k) / 3)));

  return (
    <svg
      className={`kp-costs-svg ${compact ? "kp-costs-svg--compact" : "kp-costs-svg--wide"}`}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Costo por porción entre ${dateLabel(timeline.from)} y ${dateLabel(timeline.to)}`}
    >
      {!compact &&
        yTicks.map((v) => (
          <g key={v}>
            <line x1={pad.l} x2={xEnd} y1={y(v)} y2={y(v)} className="kp-svg-grid" />
            <text x={pad.l - 8} y={y(v) + 4} textAnchor="end" className="kp-svg-tick">
              {money(v)}
            </text>
          </g>
        ))}
      <line x1={pad.l} x2={xEnd} y1={H - pad.b} y2={H - pad.b} className="kp-svg-axis" />
      {xTicks.map((d, i) => (
        <text key={d + i} x={x(d)} y={H - 8} textAnchor={i === 0 ? "start" : i === xTicks.length - 1 ? "end" : "middle"} className="kp-svg-tick">
          {dateLabel(d)}
        </text>
      ))}
      {gaps.map((g, i) => (
        <g key={`g${i}`}>
          <rect x={g.x1} y={pad.t} width={Math.max(2, g.x2 - g.x1)} height={H - pad.t - pad.b} className="kp-svg-gap" />
          {!compact && g.x2 - g.x1 > 90 && (
            <text x={g.x1 + 12} y={(H - pad.b + pad.t) / 2} className="kp-svg-tick">
              sin dato{i === 0 && timeline.baseline.cost_clp === null ? " · sin línea base" : ""}
            </text>
          )}
        </g>
      ))}
      {marks.map((e, i) => {
        const day = eventDay(e);
        const ex = x(day);
        if (e.type === "pending_invoice")
          return <line key={i} x1={ex} x2={ex} y1={pad.t} y2={H - pad.b} className="kp-svg-pending"><title>Factura pendiente · no cambia el costo</title></line>;
        if (e.type === "recipe_version")
          return <line key={i} x1={ex} x2={ex} y1={pad.t} y2={H - pad.b} className="kp-svg-recipe"><title>Cambio de receta</title></line>;
        const c = e.closing_cost_clp;
        if (c === null || c === undefined) return null;
        const flat = e.change_clp === 0;
        return (
          <circle key={i} cx={ex} cy={y(c)} r={compact ? 3 : 4} className={flat ? "kp-svg-dot kp-svg-dot--flat" : "kp-svg-dot"}>
            <title>{`${dateLabel(day)} · ${eventDelta(e).main}`}</title>
          </circle>
        );
      })}
      {lines.map((d, i) => (
        <path key={i} d={d} className="kp-svg-line" />
      ))}
    </svg>
  );
}

function addDaysLocal(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function whatChanged(e: CostTimelineEvent): string {
  switch (e.type) {
    case "pending_invoice":
      return "No cambia el costo hasta que se apruebe.";
    case "recipe_version": {
      const v = e.recipe_version;
      return `Cambio de receta${v?.from ? ` v${v.from.version}` : ""}${v?.to ? ` → v${v.to.version}` : ""}. Esta base mantiene la receta fija, así que no mueve la línea.`;
    }
    case "gap":
      return e.reason === "no_recipe" ? "Sin receta vigente: no hay costo." : e.reason === "missing_price" ? "Falta precio aprobado de un insumo: costo sin dato." : "Sin línea base.";
    case "price_eligibility":
    case "invoice_approval": {
      const parts = (e.changed_ingredients ?? []).map(
        (c) =>
          c.previous_unit_cost_clp === null
            ? `${c.name} ${unitMoney(c.new_unit_cost_clp)}/${c.unit}`
            : `${c.name} ${unitMoney(c.previous_unit_cost_clp)}${c.previous_unit && c.previous_unit !== c.unit ? `/${c.previous_unit}` : ""} → ${unitMoney(c.new_unit_cost_clp)}/${c.unit}${c.portion_delta_clp && Number(c.portion_delta_clp) !== 0 ? ` (${Number(c.portion_delta_clp) > 0 ? "+" : ""}${money(c.portion_delta_clp)})` : ""}`,
      );
      const reasons = (e.sources ?? []).filter((s) => s.effect === "no_effect" && s.no_effect_reason).map((s) => NO_EFFECT_COPY[s.no_effect_reason!]);
      const lead = e.type === "price_eligibility" ? "Factura ya aprobada entra en vigencia en su fecha de emisión. " : "";
      if (e.previous_cost_clp === null && e.new_cost_clp != null) return `${lead}Primer costo completo.${parts.length ? " " + parts.join(" · ") : ""}`;
      if (!parts.length && reasons.length) return `${lead}Sin efecto: ${[...new Set(reasons)].join("; ")}.`;
      return lead + (parts.join(" · ") || "Sin cambio de insumos.") + (reasons.length ? ` · sin efecto: ${[...new Set(reasons)].join("; ")}` : "");
    }
  }
}

function HistoryTable({ timeline, onOpenInvoice }: { timeline: CostTimeline; onOpenInvoice: (id: string) => void }) {
  const rows = historyRows(timeline);
  if (!rows.length) return <p className="kp-empty">Sin aprobaciones ni cambios en este rango.</p>;
  return (
    <div className="kp-table-wrap kp-costs-history-table">
      <table className="kp-table">
        <caption className="stock-visually-hidden">Cambios de costo</caption>
        <thead>
          <tr>
            <th scope="col">Aprobada</th>
            <th scope="col">Emitida</th>
            <th scope="col">Factura</th>
            <th scope="col">Qué cambió</th>
            <th scope="col" className="kp-num">Costo porción</th>
            <th scope="col" className="kp-num">Diferencia</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => {
            const inv = e.invoices ?? [];
            const delta = eventDelta(e);
            const tone = delta.tone === "up" ? "kp-up" : delta.tone === "down" ? "kp-down" : delta.tone === "muted" ? "kp-muted" : "";
            return (
              <tr key={i} className={`kp-costs-ev kp-costs-ev--${e.type}`}>
                <td className="kp-mono">
                  {e.type === "pending_invoice" ? <span className="kp-attention-text">pendiente</span> : dateLabel(eventDay(e))}
                  {inv.length > 1 && <span className="kp-mono-sub">{inv.length} facturas</span>}
                </td>
                <td className="kp-mono">
                  {inv.length ? inv.map((v) => <span key={v.invoice_id} className="kp-block">{v.issue_date ? dateLabel(v.issue_date) : "—"}</span>) : "—"}
                </td>
                <td>
                  {e.type === "recipe_version" ? (
                    <span className="kp-mono">receta</span>
                  ) : inv.length ? (
                    inv.map((v) => (
                      <span key={v.invoice_id} className="kp-block">
                        {v.supplier_name}{" "}
                        <button type="button" className="stock-text-button kp-mono-link" onClick={() => onOpenInvoice(v.invoice_id)}>
                          F {v.folio}
                        </button>
                        {v.is_credit && <span className="kp-small kp-muted"> · nota de crédito</span>}
                      </span>
                    ))
                  ) : (
                    "—"
                  )}
                </td>
                <td>{whatChanged(e)}</td>
                <td className="kp-num">
                  {e.type === "invoice_approval" || e.type === "price_eligibility" ? (
                    <>
                      <Value text={money(e.previous_cost_clp)} /> → <Value text={money(e.new_cost_clp)} />
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="kp-num">
                  <span className={tone}>{delta.main}</span>
                  {delta.detail && e.type !== "pending_invoice" && <span className="kp-mono-sub">{delta.detail}</span>}
                  {e.type === "pending_invoice" && inv[0] && (
                    <button type="button" className="stock-text-button kp-block" onClick={() => onOpenInvoice(inv[0].invoice_id)}>
                      Revisar factura
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HistorySentences({ timeline }: { timeline: CostTimeline }) {
  const rows = historyRows(timeline);
  if (!rows.length) return null;
  return (
    <ol className="kp-costs-sentences">
      {rows.map((e, i) => {
        const delta = eventDelta(e);
        const folios = (e.invoices ?? []).map((v) => `F ${v.folio}`).join(", ");
        return (
          <li key={i} className={`kp-costs-ev--${e.type}`}>
            <span className="kp-mono-sub">
              {e.type === "pending_invoice" ? "pendiente" : `aprob. ${dateLabel(eventDay(e))}`}
              {folios ? ` · ${folios}` : ""}
            </span>
            <span>
              {delta.main !== "—" && (
                <>
                  <strong className={delta.tone === "up" ? "kp-up" : delta.tone === "down" ? "kp-down" : ""}>{delta.main}</strong> —{" "}
                </>
              )}
              {delta.main.startsWith("sin efecto") ? whatChanged(e).replace(/^Sin efecto: /, "") : whatChanged(e)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
