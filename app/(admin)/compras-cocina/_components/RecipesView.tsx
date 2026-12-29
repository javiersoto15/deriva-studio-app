"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import {
  money,
  parseCLP,
  parseDecimal,
  percent,
  portionQuantity,
  quantity,
  unitMoney,
  dateLabel,
} from "../../../../src/kitchen-purchasing/format";
import { santiagoDay } from "../../../../src/lib/santiago";
import { newOption, recipeOptions, optionSlug, type OptionChoice } from "../../../../src/kitchen-purchasing/options";
import { portionInput, portionIssues, recipeKey, type DraftLine } from "../../../../src/kitchen-purchasing/portion";
import type {
  Course,
  ExecutiveCourseName,
  Ingredient,
  MenuItemOption,
  PortionPreview,
  Recipe,
} from "../../../../src/kitchen-purchasing/types";
import { COURSES } from "../../../../src/kitchen-purchasing/types";
import { recipeLabel } from "./CostImpact";
import { IngredientPicker } from "./IngredientPicker";
import { Banner, Field, GatedButton, Loading, Value } from "./ui";

type Kind = "carta" | "executive";

export function RecipesView({ api, onContribution }: { api: PurchasingAPI; onContribution: () => void }) {
  const [date, setDate] = useState(santiagoDay());
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [menu, setMenu] = useState<MenuItemOption[]>([]);
  const [listError, setListError] = useState("");
  const [kind, setKind] = useState<Kind>("carta");
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [yieldText, setYieldText] = useState("12");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [priceText, setPriceText] = useState("");
  const [feeText, setFeeText] = useState("");
  const [preview, setPreview] = useState<PortionPreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadRecipes = useCallback(async () => {
    setListError("");
    try {
      setRecipes((await api.listRecipes(date)).recipes);
    } catch (e) {
      setRecipes([]);
      setListError(errorMessage(e));
    }
  }, [api, date]);
  useEffect(() => {
    void loadRecipes();
  }, [loadRecipes]);
  useEffect(() => {
    api.ingredients().then(setIngredients).catch(() => setIngredients([]));
    api.menuItems().then(setMenu).catch(() => setMenu([]));
  }, [api]);

  const issues = portionIssues(yieldText, lines, ingredients);
  const issue = (f: string) => (tried ? issues.find((i) => i.field === f)?.message : undefined);

  function pickRecipe(r: Recipe) {
    setRecipeId(r.id);
    setKind(r.executive_date ? "executive" : "carta");
    setYieldText(r.yield_portions);
    setLines(r.lines.map((l) => ({ stock_item_id: l.stock_item_id, unit: l.unit, quantityText: l.quantity })));
    setPreview(null);
    setPreviewError("");
  }

  function edit<T>(fn: (v: T) => void) {
    return (v: T) => {
      fn(v);
      setRecipeId(null); // any edit turns a saved recipe into a draft quote
      setPreview(null);
    };
  }

  async function calculate() {
    setTried(true);
    if (!recipeId && issues.length) return;
    setBusy(true);
    setPreviewError("");
    try {
      const input = portionInput({
        serviceDate: date,
        recipeId,
        yieldText,
        lines,
        netPrice: kind === "carta" ? parseCLP(priceText) : null,
        fee: kind === "carta" ? parseCLP(feeText) : null,
      });
      setPreview(await api.portionPreview(input));
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.status === 404 && recipeId)
        setPreviewError(`Esa receta no está vigente el ${dateLabel(date)}. Cambia la fecha o calcula como borrador.`);
      else setPreviewError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const executiveRecipes = (recipes ?? []).filter((r) => r.executive_date);
  const cartaRecipes = (recipes ?? []).filter((r) => r.menu_item_id);

  return (
    <div className="kp-recipes">
      <div className="kp-recipes-grid">
        <section className="kp-card" aria-labelledby="kp-rec-list">
          <h2 id="kp-rec-list" className="kp-section-title">Recetas vigentes</h2>
          <Field label="Día de servicio" htmlFor="kp-rec-date">
            <input id="kp-rec-date" type="date" className="kitchen-input" value={date} onChange={(e) => { setDate(e.target.value); setPreview(null); }} />
          </Field>
          {listError && <Banner tone="blocking">{listError}</Banner>}
          {recipes === null ? (
            <Loading />
          ) : recipes.length === 0 ? (
            <p className="kp-empty">No hay recetas vigentes este día. Calcula un borrador a la derecha.</p>
          ) : (
            <ul className="kp-recipe-list">
              {[...cartaRecipes, ...executiveRecipes].map((r) => (
                <li key={r.id}>
                  <button type="button" className="kp-recipe-row" aria-pressed={recipeId === r.id} onClick={() => pickRecipe(r)}>
                    <span>{recipeLabel(r, menu)}</span>
                    <span className="kp-small kp-muted">v{r.version} · rinde {quantity(r.yield_portions)} · desde {dateLabel(r.effective_from)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="kp-card kp-quote" aria-labelledby="kp-quote-title">
          <div className="kp-quote-head">
            <h2 id="kp-quote-title" className="kp-section-title">Calcular porción</h2>
            <span className="kp-chip kp-chip--muted">Cotización temporal · no guarda nada</span>
          </div>
          <div className="kp-segment" role="radiogroup" aria-label="Tipo de receta">
            <label className="kp-segment-option">
              <input type="radio" name="kp-kind" checked={kind === "carta"} onChange={() => edit<Kind>(setKind)("carta")} />
              <span><strong>Plato de la carta</strong><span className="kp-small kp-muted">Con precio, food cost y contribución por porción</span></span>
            </label>
            <label className="kp-segment-option">
              <input type="radio" name="kp-kind" checked={kind === "executive"} onChange={() => edit<Kind>(setKind)("executive")} />
              <span><strong>Opción del Menú Ejecutivo</strong><span className="kp-small kp-muted">Solo costo del componente</span></span>
            </label>
          </div>
          {recipeId && <p className="kp-small kp-muted">Usando la receta guardada. Cualquier cambio la convierte en borrador.</p>}

          <Field label="Rinde (porciones del lote)" htmlFor="kp-yield" error={issue("yield")}>
            <div className="kp-stepper">
              <button type="button" className="stock-icon-button" aria-label="Una porción menos" onClick={() => edit<string>(setYieldText)(String(Math.max(0, (Number(parseDecimal(yieldText)) || 0) - 1)))}>−</button>
              <input id="kp-yield" className="kitchen-input kp-num" inputMode="decimal" value={yieldText} onChange={(e) => edit<string>(setYieldText)(e.target.value)} />
              <button type="button" className="stock-icon-button" aria-label="Una porción más" onClick={() => edit<string>(setYieldText)(String((Number(parseDecimal(yieldText)) || 0) + 1))}>+</button>
            </div>
          </Field>

          <h3 className="kp-subtitle">Ingredientes del lote</h3>
          <ol className="kp-draft-lines">
            {lines.map((l, i) => {
              const ing = ingredients.find((x) => x.id === l.stock_item_id);
              return (
                <li key={i} className="kp-draft-line">
                  <IngredientPicker
                    id={`kp-dl-${i}`}
                    ingredients={ingredients}
                    value={l.stock_item_id}
                    onChange={(x) => edit<DraftLine[]>(setLines)(lines.map((y, j) => (j === i ? { ...y, stock_item_id: x.id, unit: x.unit ?? "" } : y)))}
                  />
                  <Field label={`Cantidad del lote (${ing?.unit ?? l.unit ?? "unidad de stock"})`} htmlFor={`kp-dq-${i}`} error={issue(`line-${i}`)}>
                    <input
                      id={`kp-dq-${i}`}
                      className="kitchen-input kp-num"
                      inputMode="decimal"
                      value={l.quantityText}
                      onChange={(e) => edit<DraftLine[]>(setLines)(lines.map((y, j) => (j === i ? { ...y, quantityText: e.target.value } : y)))}
                    />
                  </Field>
                  <button type="button" className="stock-text-button" onClick={() => edit<DraftLine[]>(setLines)(lines.filter((_, j) => j !== i))}>
                    Quitar
                  </button>
                </li>
              );
            })}
          </ol>
          {issue("lines") && <p className="kp-error">{issue("lines")}</p>}
          <button type="button" className="stock-button stock-button--outline" onClick={() => edit<DraftLine[]>(setLines)([...lines, { stock_item_id: "", unit: "", quantityText: "" }])}>
            + Ingrediente
          </button>

          {kind === "carta" ? (
            <div className="kp-grid-2">
              <Field label="Precio neto por porción (sin IVA)" htmlFor="kp-price" hint="Opcional. Para food cost % y contribución.">
                <input id="kp-price" className="kitchen-input kp-num" inputMode="numeric" value={priceText} onChange={(e) => { setPriceText(e.target.value); setPreview(null); }} />
              </Field>
              <Field label="Comisión por porción" htmlFor="kp-fee" hint="Opcional. Sin comisión no se calcula contribución.">
                <input id="kp-fee" className="kitchen-input kp-num" inputMode="numeric" value={feeText} onChange={(e) => { setFeeText(e.target.value); setPreview(null); }} />
              </Field>
            </div>
          ) : (
            <p className="kp-small kp-muted">
              El Menú Ejecutivo se vende completo: aquí ves el costo de este componente. Para la economía del menú completo usa{" "}
              <button type="button" className="stock-text-button kp-inline" onClick={onContribution}>Contribución</button>.
            </p>
          )}

          <div className="kp-actions-bar">
            <GatedButton label="Calcular" busy={busy} busyLabel="Calculando…" onClick={() => void calculate()} />
          </div>
          {previewError && <Banner tone="blocking">{previewError}</Banner>}
          {preview && <PreviewResult preview={preview} ingredients={ingredients} kind={kind} />}
          {preview && !recipeId && (
            <SaveVersion
              api={api}
              kind={kind}
              date={date}
              recipes={recipes ?? []}
              menu={menu}
              yieldText={yieldText}
              lines={lines}
              ingredients={ingredients}
              saving={saving}
              setSaving={setSaving}
              onSaved={async () => {
                await loadRecipes();
              }}
            />
          )}
        </section>
      </div>
    </div>
  );
}

function PreviewResult({ preview, ingredients, kind }: { preview: PortionPreview; ingredients: Ingredient[]; kind: Kind }) {
  const missing = new Set(preview.missing_stock_item_ids);
  const name = (id?: string) => ingredients.find((i) => i.id === id)?.name ?? id ?? "";
  return (
    <div className="kp-preview" aria-live="polite">
      {missing.size > 0 && (
        <Banner tone="attention" title="Faltan precios">
          {[...missing].map(name).join(", ")} no tiene compra aprobada. Los costos conocidos se muestran; los totales quedan sin dato.
        </Banner>
      )}
      <div className="kp-table-wrap">
        <table className="kp-table">
          <thead>
            <tr>
              <th scope="col">Ingrediente</th>
              <th scope="col" className="kp-num">Lote</th>
              <th scope="col" className="kp-num">Por porción</th>
              <th scope="col" className="kp-num">Precio</th>
              <th scope="col" className="kp-num">Costo lote</th>
              <th scope="col" className="kp-num">Costo porción</th>
            </tr>
          </thead>
          <tbody>
            {preview.ingredients.map((i, n) => (
              <tr key={`${i.stock_item_id}-${n}`}>
                <td>{name(i.stock_item_id)}</td>
                <td className="kp-num">{quantity(i.batch_quantity)} {i.unit}</td>
                <td className="kp-num"><strong>{portionQuantity(i.quantity_per_portion, i.unit)}</strong></td>
                <td className="kp-num">
                  {missing.has(i.stock_item_id ?? "") ? (
                    <span className="kp-unknown">sin precio</span>
                  ) : (
                    <>
                      {unitMoney(i.unit_cost_clp)}/{i.unit}
                      {i.invoice_id && <span className="kp-small kp-muted"> · <a href={`?tab=facturas&factura=${encodeURIComponent(i.invoice_id)}`}>Ver factura</a></span>}
                    </>
                  )}
                </td>
                <td className="kp-num"><Value text={money(i.batch_cost_clp)} /></td>
                <td className="kp-num"><Value text={money(i.portion_cost_clp)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="kp-totals">
        <div><dt>Costo del lote</dt><dd><Value text={money(preview.batch_cost_clp)} /></dd></div>
        <div><dt>Costo por porción</dt><dd className="kp-strong"><Value text={money(preview.portion_cost_clp)} /></dd></div>
        {kind === "carta" && (
          <>
            <div><dt>Food cost por porción</dt><dd><Value text={percent(preview.food_cost_pct)} /></dd></div>
            <div><dt>Contribución por porción</dt><dd><Value text={money(preview.contribution_clp)} /></dd></div>
          </>
        )}
      </dl>
      <p className="kp-small kp-muted">Rinde {quantity(preview.yield_portions)} porciones · precios vigentes al {dateLabel(preview.service_date)}.</p>
    </div>
  );
}

function SaveVersion({
  api,
  kind,
  date,
  recipes,
  menu,
  yieldText,
  lines,
  ingredients,
  saving,
  setSaving,
  onSaved,
}: {
  api: PurchasingAPI;
  kind: Kind;
  date: string;
  recipes: Recipe[];
  menu: MenuItemOption[];
  yieldText: string;
  lines: DraftLine[];
  ingredients: Ingredient[];
  saving: boolean;
  setSaving: (b: boolean) => void;
  onSaved: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [menuItem, setMenuItem] = useState("");
  const [execDate, setExecDate] = useState(date);
  const [course, setCourse] = useState<Course>("fondo");
  const [optionId, setOptionId] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [courseNames, setCourseNames] = useState<ExecutiveCourseName[]>([]);
  const [effective, setEffective] = useState(date);
  const [message, setMessage] = useState<{ tone: "ok" | "blocking" | "attention"; text: string } | null>(null);
  const [dateRecipes, setDateRecipes] = useState<Recipe[]>([]);

  useEffect(() => {
    if (kind !== "executive" || !open) return;
    api.executiveCourses(execDate).then(setCourseNames).catch(() => setCourseNames([]));
    api.listRecipes(execDate).then((r) => setDateRecipes(r.recipes)).catch(() => setDateRecipes([]));
  }, [api, execDate, kind, open]);

  const options: OptionChoice[] = useMemo(() => {
    const fromRecipes = recipeOptions(dateRecipes, execDate, course);
    const published = courseNames
      .filter((c) => c.course === course)
      .map((c) => ({ id: optionSlug(c.name), label: c.name, source: "new" as const }))
      .filter((o) => o.id && !fromRecipes.some((r) => r.id === o.id));
    return [...fromRecipes, ...published];
  }, [dateRecipes, execDate, course, courseNames]);

  const chosenNew = optionId === "__new" ? newOption(newLabel, options) : null;
  const finalOption = optionId === "__new" ? (chosenNew?.ok ? chosenNew.choice.id : "") : optionId;
  const target =
    kind === "carta"
      ? { menu_item_id: menuItem }
      : { executive_date: execDate, course, option: finalOption };
  const key = recipeKey(target);
  const pool = kind === "executive" ? dateRecipes : recipes;
  const current = pool.filter((r) => recipeKey(r) === key).sort((a, b) => b.version - a.version)[0];
  const nextVersion = (current?.version ?? 0) + 1;
  const reason =
    kind === "carta" && !menuItem
      ? "elige el plato"
      : kind === "executive" && !finalOption
        ? chosenNew && !chosenNew.ok
          ? chosenNew.message
          : "elige la opción"
        : !effective
          ? "elige desde cuándo"
          : kind === "executive" && effective > execDate
            ? "la vigencia no puede ser después del día del menú"
            : undefined;

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const input = portionInput({ serviceDate: date, recipeId: null, yieldText, lines, netPrice: null, fee: null });
      const saved = await api.createRecipe({
        ...target,
        effective_from: effective,
        yield_portions: input.yield_portions!,
        lines: input.lines!,
        expected_version: current?.version ?? 0,
      });
      setMessage({ tone: "ok", text: `Guardada la versión ${saved.version}, vigente desde ${dateLabel(saved.effective_from)}.` });
      setOpen(false);
      await onSaved();
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.status === 409)
        setMessage({ tone: "attention", text: `Alguien guardó la versión ${nextVersion} antes. Recargamos las versiones; tu cotización sigue aquí.` });
      else setMessage({ tone: "blocking", text: errorMessage(e) });
      await onSaved();
      if (kind === "executive") api.listRecipes(execDate).then((r) => setDateRecipes(r.recipes)).catch(() => {});
    } finally {
      setSaving(false);
    }
  }

  void ingredients;
  return (
    <div className="kp-save-version">
      {!open ? (
        <button className="stock-button stock-button--outline" onClick={() => setOpen(true)}>
          Guardar como versión…
        </button>
      ) : (
        <div className="kp-card kp-save-panel">
          <h3 className="kp-subtitle">Guardar como versión</h3>
          {kind === "carta" ? (
            <Field label="Plato de la carta" htmlFor="kp-sv-item">
              <select id="kp-sv-item" className="kitchen-input" value={menuItem} onChange={(e) => setMenuItem(e.target.value)}>
                <option value="">Elige el plato…</option>
                {menu.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}{m.section ? ` · ${m.section}` : ""}</option>
                ))}
              </select>
            </Field>
          ) : (
            <>
              <div className="kp-grid-2">
                <Field label="Día del Menú Ejecutivo" htmlFor="kp-sv-date">
                  <input id="kp-sv-date" type="date" className="kitchen-input" value={execDate} onChange={(e) => { setExecDate(e.target.value); setOptionId(""); }} />
                </Field>
                <Field label="Tiempo" htmlFor="kp-sv-course">
                  <select id="kp-sv-course" className="kitchen-input" value={course} onChange={(e) => { setCourse(e.target.value as Course); setOptionId(""); }}>
                    {COURSES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Opción" htmlFor="kp-sv-option" hint="Si ya hay receta para esta opción, se usa su identificador exacto.">
                <select id="kp-sv-option" className="kitchen-input" value={optionId} onChange={(e) => setOptionId(e.target.value)}>
                  <option value="">Elige la opción…</option>
                  {options.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}{o.source === "recipe" ? " · con receta" : ""}</option>
                  ))}
                  <option value="__new">Otra opción…</option>
                </select>
              </Field>
              {optionId === "__new" && (
                <Field label="Nombre de la opción" htmlFor="kp-sv-new" error={chosenNew && !chosenNew.ok && newLabel ? chosenNew.message : undefined}>
                  <input id="kp-sv-new" className="kitchen-input" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
                </Field>
              )}
            </>
          )}
          <Field label="Vigente desde" htmlFor="kp-sv-eff">
            <input id="kp-sv-eff" type="date" className="kitchen-input" value={effective} onChange={(e) => setEffective(e.target.value)} />
          </Field>
          {!reason && (
            <p className="kp-small">
              Esto crea la versión {nextVersion}
              {current ? `; los días anteriores siguen con la ${current.version}` : ""}.
            </p>
          )}
          <div className="kp-row">
            <GatedButton label={`Guardar versión ${nextVersion}`} reason={reason} busy={saving} onClick={() => void save()} />
            <button className="stock-text-button" onClick={() => setOpen(false)}>Cancelar</button>
          </div>
        </div>
      )}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
    </div>
  );
}
