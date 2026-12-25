"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { preflightSalesCSV, SALES_PILOT_MAX_ROWS } from "../../../../src/kitchen-purchasing/csv";
import { dateLabel, momentLabel, money, quantity } from "../../../../src/kitchen-purchasing/format";
import {
  blockerSentence,
  buildReview,
  draftChanged,
  draftFromImport,
  evidenceBlockers,
  groups,
  isReviewed,
  linesByProduct,
  persistedReview,
  refundCandidates,
  salesFacts,
  saveBlockers,
  type EvidenceDraft,
  type SalesDraft,
  type Scope,
} from "../../../../src/kitchen-purchasing/sales";
import {
  applyChoices,
  applyFees,
  executiveDays,
  executiveSales,
  linesNeedingFee,
  suggestChoices,
  suggestScopes,
  type DayMenu,
  type ScopeSuggestion,
} from "../../../../src/kitchen-purchasing/autoassign";
import type { ExecutiveChoice, MenuItemOption, SalesImport, SalesLine } from "../../../../src/kitchen-purchasing/types";
import { Banner, GatedButton, Loading, Value } from "./ui";
import { SalesRowSheet } from "./SalesRowSheet";
import { ExecutiveDays, FeeBulk, type DayRow } from "./SalesAssist";

const es = new Intl.NumberFormat("es-CL");

export function SalesView({
  api,
  importId,
  onOpen,
  onBack,
  onUseInContribution,
}: {
  api: PurchasingAPI;
  importId?: string;
  onOpen: (id: string) => void;
  onBack: () => void;
  onUseInContribution: (id: string) => void;
}) {
  if (importId) return <SalesReviewScreen api={api} importId={importId} onBack={onBack} onUseInContribution={onUseInContribution} />;
  return <SalesInbox api={api} onOpen={onOpen} />;
}

export function importStatus(imp: SalesImport): string {
  return isReviewed(imp) ? `Revisada el ${momentLabel(imp.reviewed_at)}` : "Sin revisión guardada";
}

function SalesInbox({ api, onOpen }: { api: PurchasingAPI; onOpen: (id: string) => void }) {
  const [imports, setImports] = useState<SalesImport[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try {
      setImports((await api.listSalesImports()).imports);
    } catch (e) {
      setImports([]);
      setError(errorMessage(e));
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <div className="kp-inbox-grid">
      <div className="kp-inbox-list">
        <h2 className="kp-section-title">Ventas SumUp importadas</h2>
        <p className="kp-small kp-muted">Importación revisada de la exportación detallada. No descuenta stock ni conecta SumUp en vivo.</p>
        {error && <Banner tone="blocking" actions={<button className="stock-button stock-button--outline" onClick={() => void load()}>Reintentar</button>}>{error}</Banner>}
        {imports === null ? (
          <Loading />
        ) : imports.length === 0 && !error ? (
          <p className="kp-empty">Aún no hay ventas importadas. Sube la exportación a la derecha.</p>
        ) : (
          <ul className="kp-invoice-list" aria-label="Importaciones de ventas">
            {imports.map((imp) => (
              <li key={imp.id}>
                <button type="button" className="kp-invoice-row kp-import-row" onClick={() => onOpen(imp.id)}>
                  <span className="kp-invoice-supplier">
                    <strong>{dateLabel(imp.from)} – {dateLabel(imp.to)}</strong>
                    <span className="kp-small kp-muted">cargada el {momentLabel(imp.created_at)} · {es.format(imp.line_count)} filas</span>
                  </span>
                  <span className={`kp-chip ${isReviewed(imp) ? "kp-chip--ok" : "kp-chip--attention"}`}>{importStatus(imp)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <SalesUpload api={api} onOpen={onOpen} />
    </div>
  );
}

function SalesUpload({ api, onOpen }: { api: PurchasingAPI; onOpen: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tone: "blocking" | "attention"; text: string; existing?: string } | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  async function upload(file: File) {
    setResult(null);
    const text = file.size <= 4 * 1024 * 1024 ? await file.text().catch(() => null) : null;
    const check = preflightSalesCSV(file.name, file.size, text);
    if (!check.ok) {
      if (input.current) input.current.value = "";
      return setResult({ tone: "blocking", text: check.message });
    }
    setBusy(true);
    try {
      const created = await api.uploadSalesCSV(file);
      onOpen(created.id);
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.problem?.existing_import_id)
        setResult({ tone: "attention", text: errorMessage(e), existing: e.problem.existing_import_id });
      else if (e instanceof PurchasingRequestError && e.ambiguous)
        setResult({ tone: "attention", text: "No sabemos si se cargó. Sube el mismo archivo otra vez: si ya estaba, te llevamos a esa importación." });
      else setResult({ tone: "blocking", text: errorMessage(e) });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <aside className="kp-upload" aria-labelledby="kp-sales-upload">
      <h2 id="kp-sales-upload" className="kp-section-title">Subir ventas</h2>
      <div className="kp-dropzone">
        <p>Sube la exportación detallada por ítem de SumUp, en español y sin editarla.</p>
        <p className="kp-small kp-muted">CSV hasta 4 MB y {es.format(SALES_PILOT_MAX_ROWS)} filas (límite del piloto). Si es más grande, exporta por quincena.</p>
        <label className="stock-button kp-file-button">
          {busy ? "Importando…" : "Elegir CSV"}
          <input
            ref={input}
            type="file"
            accept=".csv,text/csv"
            className="stock-visually-hidden"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
        </label>
      </div>
      <p className="kp-small kp-muted">Las propinas se excluyen solas. Nada descuenta stock de cocina.</p>
      {result && (
        <Banner tone={result.tone} actions={result.existing ? <button className="stock-button stock-button--outline" onClick={() => onOpen(result.existing!)}>Abrir importación existente</button> : undefined}>
          {result.text}
        </Banner>
      )}
    </aside>
  );
}

const SCOPES: { id: Scope["scope"]; label: string }[] = [
  { id: "menu_item", label: "Carta" },
  { id: "executive", label: "Ejecutivo" },
  { id: "exclude", label: "Excluir" },
];

function SalesReviewScreen({
  api,
  importId,
  onBack,
  onUseInContribution,
}: {
  api: PurchasingAPI;
  importId: string;
  onBack: () => void;
  onUseInContribution: (id: string) => void;
}) {
  const [imp, setImp] = useState<SalesImport | null>(null);
  const [draft, setDraft] = useState<SalesDraft | null>(null);
  const [menu, setMenu] = useState<MenuItemOption[]>([]);
  const [menuState, setMenuState] = useState<"loading" | "ok" | "error">("loading");
  // Suggestions shown as "sugerido" until saved, changed or removed.
  const [suggested, setSuggested] = useState<Record<string, ScopeSuggestion>>({});
  const [autoChoices, setAutoChoices] = useState<Record<string, ExecutiveChoice[]>>({});
  const [days, setDays] = useState<Record<string, DayMenu | "loading" | "error">>({});
  const suggestedFor = useRef("");
  const choicesSeen = useRef(new Set<string>());
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ tone: "ok" | "attention" | "blocking"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [row, setRow] = useState<SalesLine | null>(null);
  const [stale, setStale] = useState<SalesImport | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const fresh = await api.getSalesImport(importId);
      setImp(fresh);
      setDraft(draftFromImport(fresh));
    } catch (e) {
      setError(
        e instanceof PurchasingRequestError && e.code === "response_interrupted"
          ? "La importación es demasiado grande para abrirla aquí. Exporta por quincena."
          : errorMessage(e),
      );
    }
  }, [api, importId]);
  const loadMenu = useCallback(() => {
    setMenuState("loading");
    api
      .menuItems()
      .then((m) => {
        setMenu(m);
        setMenuState("ok");
      })
      .catch(() => {
        setMenu([]);
        setMenuState("error");
      });
  }, [api]);
  useEffect(() => {
    void load();
    loadMenu();
  }, [load, loadMenu]);

  // 1. Pre-assign unassigned groups once per loaded revision of the import.
  useEffect(() => {
    if (!imp || !draft || menuState !== "ok") return;
    const at = `${imp.id}:${imp.revision}`;
    if (suggestedFor.current === at) return;
    suggestedFor.current = at;
    const found = suggestScopes(imp, draft, menu);
    setSuggested(found);
    if (Object.keys(found).length)
      setDraft((d) => (d ? { ...d, scopes: { ...d.scopes, ...Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.scope])) } } : d));
  }, [imp, draft, menu, menuState]);

  // 2. Read the published Menú Ejecutivo (and saved recipes) of each day with executive sales.
  const executive = useMemo(() => (imp && draft ? executiveDays(imp, draft, autoChoices) : []), [imp, draft, autoChoices]);
  const loadDay = useCallback(
    (date: string) => {
      setDays((m) => ({ ...m, [date]: "loading" }));
      Promise.all([api.executiveCourses(date), api.listRecipes(date).then((r) => r.recipes)])
        .then(([courses, recipes]) => setDays((m) => ({ ...m, [date]: { courses, recipes } })))
        .catch(() => setDays((m) => ({ ...m, [date]: "error" })));
    },
    [api],
  );
  useEffect(() => {
    for (const { date } of executive) if (!(date in days)) loadDay(date);
  }, [executive, days, loadDay]);

  // 3. Fill entrada/queque each sale proves; each row is considered once.
  useEffect(() => {
    if (!imp || !draft) return;
    const patch: Record<string, ExecutiveChoice[]> = {};
    for (const l of executiveSales(imp, draft)) {
      const day = days[l.service_date];
      if (typeof day !== "object" || choicesSeen.current.has(l.id)) continue;
      choicesSeen.current.add(l.id);
      const have = new Set((draft.evidence[l.id]?.executive_choices ?? []).map((c) => c.course));
      const add = suggestChoices(l, day).filter((c) => !have.has(c.course));
      if (add.length) patch[l.id] = add;
    }
    if (!Object.keys(patch).length) return;
    setAutoChoices((a) => ({ ...a, ...patch }));
    setDraft((d) => (d ? applyChoices(d, patch) : d));
  }, [imp, draft, days]);

  // Every pass over the lines runs once per import or once per draft, never
  // per render: an import can hold 9.000 lines.
  const loaded = useMemo(() => (imp ? { byProduct: linesByProduct(imp), persisted: persistedReview(imp) } : null), [imp]);
  const derived = useMemo(
    () =>
      imp && draft && loaded
        ? {
            facts: salesFacts(imp, draft),
            blockers: saveBlockers(imp, draft),
            rowBlockers: evidenceBlockers(imp, draft),
            changed: draftChanged(imp, draft, loaded.persisted),
            feePending: linesNeedingFee(imp, draft).length,
          }
        : null,
    [imp, draft, loaded],
  );
  // One shared list: React skips it whole instead of diffing it per group.
  const dishOptions = useMemo(
    () =>
      menu.map((m) => (
        <option key={m.id} value={m.id}>{m.name}{m.section ? ` · ${m.section}` : ""}</option>
      )),
    [menu],
  );
  if (error)
    return (
      <div>
        <button className="stock-text-button" onClick={onBack}>← Ventas</button>
        <Banner tone="blocking" actions={<button className="stock-button stock-button--outline" onClick={() => void load()}>Reintentar</button>}>{error}</Banner>
      </div>
    );
  if (!imp || !draft || !loaded || !derived) return <Loading label="Abriendo importación…" />;

  const { facts, blockers, rowBlockers, changed, feePending } = derived;
  const { tips } = facts;
  const reviewed = isReviewed(imp);
  const saveReason = blockers.length
    ? blockerSentence(blockers)
    : rowBlockers.length
      ? `fila ${rowBlockers[0].line.source_row}: ${rowBlockers[0].message}`
      : !changed && reviewed
        ? "sin cambios"
        : undefined;
  const suggestedCount = Object.keys(suggested).length;
  const autoChoiceRows = Object.keys(autoChoices).length;
  const openCount = groups(imp).filter((p) => !draft.scopes[p.key!]).length;
  const dayRows: DayRow[] = executive.map((d) => ({ ...d, menu: days[d.date] ?? "loading" }));

  function setScope(key: string, scope: Scope | null) {
    setDraft((d) => (d ? { ...d, scopes: { ...d.scopes, [key]: scope }, reselect: d.reselect.filter((k) => k !== key) } : d));
    if (suggested[key]) setSuggested(({ [key]: _, ...rest }) => rest);
  }
  /** Undo every suggestion still untouched; operator choices stay. */
  function clearSuggestions() {
    setDraft((d) => {
      if (!d) return d;
      const scopes = { ...d.scopes };
      for (const [k, s] of Object.entries(suggested)) if (JSON.stringify(scopes[k]) === JSON.stringify(s.scope)) scopes[k] = null;
      const evidence = { ...d.evidence };
      for (const [id, added] of Object.entries(autoChoices)) {
        const cur = evidence[id];
        if (!cur?.executive_choices) continue;
        const left = cur.executive_choices.filter((c) => !added.some((a) => a.course === c.course && a.option === c.option));
        const next = { ...cur, executive_choices: left.length ? left : undefined };
        if (!left.length) delete next.executive_choices;
        if (Object.keys(next).length) evidence[id] = next;
        else delete evidence[id];
      }
      return { ...d, scopes, evidence };
    });
    setSuggested({});
    setAutoChoices({});
  }
  function applyFondo(date: string, option: string) {
    if (!imp) return;
    setDraft((d) => {
      if (!d) return d;
      const patch = Object.fromEntries(
        executiveSales(imp, d, "fondo")
          .filter((l) => l.service_date === date)
          .map((l) => [l.id, [{ course: "fondo" as const, option }]]),
      );
      return applyChoices(d, patch);
    });
  }
  function applyFeeRate(rate: number) {
    if (!imp) return;
    setDraft((d) => (d ? applyFees(d, linesNeedingFee(imp, d), rate) : d));
  }
  function setEvidence(lineId: string, e: EvidenceDraft | null) {
    setDraft((d) => {
      if (!d) return d;
      const evidence = { ...d.evidence };
      if (e && Object.keys(e).length) evidence[lineId] = e;
      else delete evidence[lineId];
      return { ...d, evidence };
    });
  }

  async function save() {
    if (!imp || !draft) return;
    setSaving(true);
    setNotice(null);
    const body = buildReview(imp, draft);
    try {
      const saved = await api.reviewSalesImport(imp.id, body);
      setImp(saved);
      setDraft(draftFromImport(saved));
      setSuggested({});
      setAutoChoices({});
      setNotice({ tone: "ok", text: "Revisión guardada. Ya puedes usarla en Contribución." });
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.code === "sales_import_revision") {
        try {
          setStale(await api.getSalesImport(imp.id));
        } catch {
          setNotice({ tone: "blocking", text: errorMessage(e) });
        }
      } else if (e instanceof PurchasingRequestError && (e.ambiguous || e.code === "response_interrupted")) {
        // Outcome unknown: read the persisted review before any retry.
        try {
          const fresh = await api.getSalesImport(imp.id);
          if (fresh.revision > draft.revision && JSON.stringify(buildReview(fresh, draftFromImport(fresh)).mappings) === JSON.stringify(body.mappings)) {
            setImp(fresh);
            setDraft(draftFromImport(fresh));
            setNotice({ tone: "ok", text: "Comprobamos: la revisión sí se guardó." });
          } else setNotice({ tone: "attention", text: "No se guardó. Tus cambios siguen aquí; puedes reintentar." });
        } catch {
          setNotice({ tone: "attention", text: "No sabemos si se guardó. Recarga la importación antes de reintentar." });
        }
      } else {
        setNotice({ tone: "blocking", text: errorMessage(e) });
      }
    } finally {
      setSaving(false);
    }
  }

  const visibleGroups = groups(imp).sort((a, b) => {
    const rank = (k: string) => (!draft.scopes[k] ? 0 : suggested[k] ? 1 : 2);
    return rank(a.key!) - rank(b.key!) || (b.rows ?? 0) - (a.rows ?? 0);
  });

  return (
    <div className="kp-sales-review">
      <button className="stock-text-button" onClick={onBack}>← Ventas</button>
      <div className="kp-review-head">
        <div>
          <h2 className="kp-review-title">Ventas {dateLabel(imp.from)} – {dateLabel(imp.to)}</h2>
          <p className="kp-small kp-muted">
            cargada el {momentLabel(imp.created_at)} · {reviewed ? `revisada el ${momentLabel(imp.reviewed_at)}` : "sin revisión guardada"} · rev. {imp.revision} · {es.format(imp.line_count)} filas
          </p>
        </div>
        <div className="kp-row kp-head-actions">
          <GatedButton label="Guardar revisión" reason={saveReason} busy={saving} onClick={() => void save()} />
          <GatedButton
            label="Usar en contribución"
            variant="outline"
            reason={reviewed ? undefined : "después de guardar"}
            onClick={() => onUseInContribution(imp.id)}
          />
        </div>
      </div>
      {reviewed && changed && <p className="kp-small kp-attention-text">Tienes cambios sin guardar. Contribución usa la última revisión guardada.</p>}
      {stale && (
        <Banner tone="blocking" title="Alguien guardó esta revisión antes que tú" role="alert" actions={
          <>
            <button className="stock-button" onClick={() => { setImp(stale); setDraft({ ...draft, revision: stale.revision }); setStale(null); setNotice({ tone: "attention", text: "Tus cambios quedaron sobre la revisión guardada. Revisa y guarda." }); }}>
              Mantener mis cambios
            </button>
            <button className="stock-text-button" onClick={() => { setImp(stale); setDraft(draftFromImport(stale)); setStale(null); }}>
              Cargar lo guardado
            </button>
          </>
        }>
          La versión guardada ({stale.revision}) reemplaza mis cambios si eliges “Cargar lo guardado”.
        </Banner>
      )}
      {notice && <Banner tone={notice.tone}>{notice.text}</Banner>}
      {draft.reselect.length > 0 && (
        <Banner tone="attention" title="Vuelve a elegir">
          Un grupo solo de reembolsos no guarda su asignación al reabrir: {draft.reselect.map((k) => imp.products?.find((p) => p.key === k)?.name ?? k).join(", ")}.
        </Banner>
      )}

      <dl className="kp-facts">
        <div><dt>Ventas netas</dt><dd>{money(facts.netSales)}</dd></div>
        <div><dt>Propinas excluidas</dt><dd>{money(facts.tips.gross_clp)}</dd></div>
        <div><dt>Reembolsos vinculados</dt><dd>{facts.refunds.linked} de {facts.refunds.total}</dd></div>
        <div><dt>Elecciones del Ejecutivo</dt><dd>{facts.choices.withChoices} de {facts.choices.total}</dd></div>
        <div><dt>Comisión</dt><dd>{facts.feesKnown.known === 0 ? <Value text="sin dato" /> : `${facts.feesKnown.known} de ${facts.feesKnown.total} filas`}</dd></div>
      </dl>

      {menuState === "error" && (
        <Banner tone="attention" actions={<button className="stock-button stock-button--outline" onClick={loadMenu}>Reintentar</button>}>
          No pudimos leer la carta, así que no hay sugerencias. Puedes asignar a mano.
        </Banner>
      )}
      {(suggestedCount > 0 || autoChoiceRows > 0) && (
        <Banner
          tone="info"
          title="Prellenamos la revisión desde la carta y el Menú Ejecutivo"
          actions={<button className="stock-text-button" onClick={clearSuggestions}>Quitar sugerencias</button>}
        >
          {[
            suggestedCount ? `${es.format(suggestedCount)} ${suggestedCount === 1 ? "grupo asignado" : "grupos asignados"}` : "",
            autoChoiceRows ? `entrada y queque en ${es.format(autoChoiceRows)} ${autoChoiceRows === 1 ? "venta" : "ventas"} del Ejecutivo` : "",
          ]
            .filter(Boolean)
            .join(" · ")}
          . Revisa lo marcado “sugerido”; nada se guarda hasta que presiones Guardar revisión.
        </Banner>
      )}

      <h3 className="kp-section-title">Grupos de producto</h3>
      <p className="kp-small kp-muted">
        {openCount
          ? `${es.format(openCount)} ${openCount === 1 ? "grupo queda" : "grupos quedan"} por asignar a mano, arriba. Los demás vienen de la carta: cámbialos si no corresponden.`
          : "Todos los grupos tienen asignación. Cambia cualquiera que no corresponda."}
      </p>
      <ul className="kp-groups" aria-label="Grupos de producto">
        {visibleGroups.map((p) => {
          const s = draft.scopes[p.key!];
          const lines = loaded.byProduct.get(p.key!) ?? [];
          const refundOnly = lines.every((l) => l.kind === "refund");
          return (
            <li key={p.key} className={`kp-group ${s ? "" : "kp-group--open"}`}>
              <div className="kp-group-main">
                <div className="kp-group-name">
                  <strong>{p.name}</strong>
                  <span className="kp-small kp-muted">{[p.category, p.sku].filter(Boolean).join(" · ")} · {es.format(p.rows ?? 0)} filas{refundOnly ? " · solo reembolsos" : ""}</span>
                  {suggested[p.key!] && (
                    <span className="kp-suggest">
                      <span className="kp-chip kp-chip--muted">sugerido</span>
                      <span className="kp-small kp-muted">{suggested[p.key!].reason}</span>
                    </span>
                  )}
                </div>
                <div className="kp-scope" role="radiogroup" aria-label={`Asignación de ${p.name}`}>
                  {SCOPES.map((o) => (
                    <label key={o.id} className="kp-scope-option">
                      <input
                        type="radio"
                        name={`scope-${p.key}`}
                        checked={s?.scope === o.id}
                        onChange={() => setScope(p.key!, o.id === "menu_item" ? { scope: "menu_item", menu_item_id: s?.scope === "menu_item" ? s.menu_item_id : "" } : ({ scope: o.id } as Scope))}
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </div>
                {s?.scope === "menu_item" && (
                  <select
                    className="kitchen-input kp-dish"
                    aria-label={`Plato para ${p.name}`}
                    value={s.menu_item_id}
                    onChange={(e) => setScope(p.key!, { scope: "menu_item", menu_item_id: e.target.value })}
                  >
                    <option value="">Elige el plato…</option>
                    {dishOptions}
                  </select>
                )}
                {s && s.scope !== "exclude" && (
                  <button type="button" className="stock-text-button" aria-expanded={openGroup === p.key} onClick={() => setOpenGroup(openGroup === p.key ? null : p.key!)}>
                    {openGroup === p.key ? "Ocultar filas" : "Ver filas"}
                  </button>
                )}
              </div>
              {openGroup === p.key && s && s.scope !== "exclude" && (
                <GroupRows lines={lines} draft={draft} onRow={setRow} />
              )}
            </li>
          );
        })}
        <li className="kp-group kp-group--locked">
          <div className="kp-group-main">
            <div className="kp-group-name">
              <strong>Propinas excluidas</strong>
              <span className="kp-small kp-muted">{es.format(tips.rows)} filas · {money(tips.gross_clp)} · no se asignan</span>
            </div>
          </div>
        </li>
      </ul>
      {dayRows.length > 0 && <ExecutiveDays rows={dayRows} onApplyFondo={applyFondo} onRetry={loadDay} />}
      <FeeBulk pending={feePending} onApply={applyFeeRate} />
      <p className="kp-small kp-muted">Nada descuenta stock de cocina ni conecta SumUp en vivo.</p>

      {row && (
        <SalesRowSheet
          api={api}
          line={row}
          imp={imp}
          draft={draft}
          candidates={row.kind === "refund" ? refundCandidates(imp, draft, row) : []}
          onClose={() => setRow(null)}
          onApply={(e) => {
            setEvidence(row.id, e);
            setRow(null);
          }}
        />
      )}
    </div>
  );
}

const PAGE = 40;

function GroupRows({ lines, draft, onRow }: { lines: SalesLine[]; draft: SalesDraft; onRow: (l: SalesLine) => void }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <div className="kp-group-rows">
      <ul>
        {lines.slice(0, shown).map((l) => {
          const e = draft.evidence[l.id];
          const tags: string[] = [];
          if (e?.executive_choices?.length) tags.push(`${e.executive_choices.length} elecciones`);
          if (l.kind === "refund") tags.push(e?.refunded_sale_id ? "vinculado" : "sin vincular");
          if (e?.refund_disposition) tags.push(e.refund_disposition === "served" ? "se sirvió" : e.refund_disposition === "not_served" ? "no se sirvió" : "no sé");
          return (
            <li key={l.id}>
              <button type="button" className="kp-sales-row" onClick={() => onRow(l)}>
                <span className="stock-mono kp-small">fila {l.source_row}</span>
                <span className="kp-small">{dateLabel(l.service_date)} {l.service_time ?? ""}</span>
                <span className="kp-small">{l.kind === "refund" ? "Reembolso" : "Venta"} · {quantity(l.units ?? null)} un</span>
                <span className="kp-money">{money(l.net_clp)}</span>
                <span className="kp-small kp-muted">
                  {typeof e?.variable_fees_clp === "number" ? `comisión ${money(e.variable_fees_clp)}` : "comisión sin dato"}
                  {tags.length ? " · " + tags.join(" · ") : ""}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {lines.length > shown && (
        <button type="button" className="stock-text-button" onClick={() => setShown((n) => n + PAGE)}>
          Ver {Math.min(PAGE, lines.length - shown)} filas más de {es.format(lines.length - shown)}
        </button>
      )}
    </div>
  );
}

