"use client";
import { useEffect, useMemo, useState } from "react";
import type { PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { dateLabel, money, parseCLP, quantity } from "../../../../src/kitchen-purchasing/format";
import { newOption, optionSlug, recipeOptions, humanizeOption, type OptionChoice } from "../../../../src/kitchen-purchasing/options";
import type { EvidenceDraft, SalesDraft } from "../../../../src/kitchen-purchasing/sales";
import type { Course, ExecutiveChoice, ExecutiveCourseName, Recipe, RefundDisposition, SalesImport, SalesLine } from "../../../../src/kitchen-purchasing/types";
import { COURSES } from "../../../../src/kitchen-purchasing/types";
import { Field, Sheet } from "./ui";

const DISPOSITIONS: { id: RefundDisposition | ""; label: string }[] = [
  { id: "served", label: "Sí, se sirvió" },
  { id: "not_served", label: "No se sirvió" },
  { id: "unknown", label: "No sé" },
  { id: "", label: "Sin indicar" },
];

// Per-date caches so opening many rows of the same day costs one request each.
const recipeCache = new Map<string, Promise<Recipe[]>>();
const courseCache = new Map<string, Promise<ExecutiveCourseName[]>>();

export function SalesRowSheet({
  api,
  line,
  imp,
  draft,
  candidates,
  onClose,
  onApply,
}: {
  api: PurchasingAPI;
  line: SalesLine;
  imp: SalesImport;
  draft: SalesDraft;
  candidates: SalesLine[];
  onClose: () => void;
  onApply: (e: EvidenceDraft | null) => void;
}) {
  const current = draft.evidence[line.id] ?? {};
  const scope = line.product_key ? draft.scopes[line.product_key] : null;
  const executive = line.kind === "sale" && scope?.scope === "executive";
  const [fee, setFee] = useState(typeof current.variable_fees_clp === "number" ? String(current.variable_fees_clp) : "");
  const [choices, setChoices] = useState<Partial<Record<Course, string>>>(
    Object.fromEntries((current.executive_choices ?? []).map((c) => [c.course, c.option])),
  );
  const [newLabels, setNewLabels] = useState<Partial<Record<Course, string>>>({});
  const [refundOf, setRefundOf] = useState(current.refunded_sale_id ?? "");
  const [disposition, setDisposition] = useState<RefundDisposition | "">(current.refund_disposition ?? "");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [courseNames, setCourseNames] = useState<ExecutiveCourseName[]>([]);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!executive) return;
    const d = line.service_date;
    if (!recipeCache.has(d)) recipeCache.set(d, api.listRecipes(d).then((r) => r.recipes).catch(() => []));
    if (!courseCache.has(d)) courseCache.set(d, api.executiveCourses(d).catch(() => []));
    let live = true;
    void recipeCache.get(d)!.then((r) => live && setRecipes(r));
    void courseCache.get(d)!.then((c) => live && setCourseNames(c));
    return () => {
      live = false;
    };
  }, [api, executive, line.service_date]);

  const optionsFor = useMemo(
    () => (course: Course): OptionChoice[] => {
      const fromRecipes = recipeOptions(recipes, line.service_date, course);
      const published = courseNames
        .filter((c) => c.course === course)
        .map((c) => ({ id: optionSlug(c.name), label: c.name, source: "new" as const }))
        .filter((o) => o.id && !fromRecipes.some((r) => r.id === o.id));
      // A saved choice that matches neither list is still shown exactly as stored.
      const saved = choices[course];
      const extra =
        saved && saved !== "__new" && !fromRecipes.some((o) => o.id === saved) && !published.some((o) => o.id === saved)
          ? [{ id: saved, label: humanizeOption(saved), source: "new" as const }]
          : [];
      return [...fromRecipes, ...published, ...extra];
    },
    [recipes, courseNames, line.service_date, choices],
  );

  const feeValue = fee.trim() === "" ? null : parseCLP(fee);
  const feeError = fee.trim() !== "" && feeValue === null ? "Escribe la comisión en pesos, o déjala vacía (sin dato)." : "";
  const optionErrors: Partial<Record<Course, string>> = {};
  const resolvedChoices: ExecutiveChoice[] = [];
  if (executive)
    for (const c of COURSES) {
      const v = choices[c.id];
      if (!v) continue;
      if (v === "__new") {
        const r = newOption(newLabels[c.id] ?? "", optionsFor(c.id));
        if (r.ok) resolvedChoices.push({ course: c.id, option: r.choice.id });
        else optionErrors[c.id] = r.message;
      } else resolvedChoices.push({ course: c.id, option: v });
    }
  const linkError = disposition === "not_served" && !refundOf ? "“No se sirvió” necesita la venta original vinculada." : "";
  const hasErrors = Boolean(feeError || linkError || Object.keys(optionErrors).length);

  function apply() {
    setTried(true);
    if (hasErrors) return;
    const e: EvidenceDraft = {};
    if (feeValue !== null) e.variable_fees_clp = feeValue;
    if (executive && resolvedChoices.length) e.executive_choices = resolvedChoices;
    if (line.kind === "refund") {
      if (refundOf) e.refunded_sale_id = refundOf;
      if (disposition) e.refund_disposition = disposition;
    }
    onApply(Object.keys(e).length ? e : null);
  }

  const groupName = (key?: string) => imp.products?.find((p) => p.key === key)?.name ?? "";

  return (
    <Sheet
      title={`Fila ${line.source_row ?? ""} · ${line.name}`}
      onClose={onClose}
      footer={
        <div className="kp-sheet-actions">
          {tried && hasErrors && <p className="kp-gated-reason">Revisa los campos marcados.</p>}
          <button className="stock-button" data-autofocus onClick={apply}>Aplicar a la fila</button>
        </div>
      }
    >
      <dl className="kp-row-facts">
        <div><dt>Fecha</dt><dd>{dateLabel(line.service_date)} {line.service_time ?? ""}</dd></div>
        <div><dt>Tipo</dt><dd>{line.kind === "refund" ? "Reembolso" : "Venta"} · {quantity(line.units ?? null)} un</dd></div>
        <div><dt>Neto</dt><dd>{money(line.net_clp)}</dd></div>
        <div><dt>Bruto</dt><dd>{money(line.gross_clp)}</dd></div>
      </dl>

      {executive && (
        <fieldset className="kp-fieldset">
          <legend>Elecciones del Menú Ejecutivo</legend>
          <p className="kp-small kp-muted">Solo si tienes la evidencia (comanda, ticket). Lo que no sepas queda sin elección.</p>
          {COURSES.map((c) => (
            <div key={c.id} className="kp-choice">
              <Field label={c.label} htmlFor={`kp-ch-${c.id}`} error={tried ? optionErrors[c.id] : undefined}>
                <select
                  id={`kp-ch-${c.id}`}
                  className="kitchen-input"
                  value={choices[c.id] ?? ""}
                  onChange={(e) => setChoices((x) => ({ ...x, [c.id]: e.target.value || undefined }))}
                >
                  <option value="">Sin elección</option>
                  {optionsFor(c.id).map((o) => (
                    <option key={o.id} value={o.id}>{o.label}{o.source === "recipe" ? " · con receta" : ""}</option>
                  ))}
                  <option value="__new">Otra opción…</option>
                </select>
              </Field>
              {choices[c.id] === "__new" && (
                <Field label={`Nombre de la opción (${c.label.toLowerCase()})`} htmlFor={`kp-chn-${c.id}`}>
                  <input id={`kp-chn-${c.id}`} className="kitchen-input" value={newLabels[c.id] ?? ""} onChange={(e) => setNewLabels((x) => ({ ...x, [c.id]: e.target.value }))} />
                </Field>
              )}
            </div>
          ))}
        </fieldset>
      )}

      {line.kind === "refund" && (
        <fieldset className="kp-fieldset">
          <legend>Reembolso</legend>
          <div role="radiogroup" aria-label="¿Se sirvió?">
            {DISPOSITIONS.map((d) => (
              <label key={d.id || "none"} className="kp-check">
                <input type="radio" name="kp-disp" checked={disposition === d.id} onChange={() => setDisposition(d.id)} />
                {d.label}
              </label>
            ))}
          </div>
          <Field label="Venta original" htmlFor="kp-refund-of" error={tried ? linkError : undefined} hint="Misma asignación, del mismo día o antes. Se puede dejar sin vincular salvo “No se sirvió”.">
            <select id="kp-refund-of" className="kitchen-input" value={refundOf} onChange={(e) => setRefundOf(e.target.value)}>
              <option value="">Sin vincular</option>
              {candidates.slice(0, 200).map((s) => (
                <option key={s.id} value={s.id}>
                  fila {s.source_row} · {dateLabel(s.service_date)} {s.service_time ?? ""} · {money(s.net_clp)}
                  {s.product_key !== line.product_key ? ` · otro grupo (${groupName(s.product_key)}), misma opción` : ""}
                </option>
              ))}
            </select>
          </Field>
          {candidates.length === 0 && <p className="kp-small kp-muted">No hay ventas con la misma asignación hasta esta fecha.</p>}
        </fieldset>
      )}

      <Field label="Comisión variable de esta fila (CLP)" htmlFor="kp-fee" error={tried ? feeError : undefined} hint="Vacía = sin dato. Nunca se asume $0.">
        <input id="kp-fee" className="kitchen-input kp-num" inputMode="numeric" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="sin dato" />
      </Field>
    </Sheet>
  );
}
