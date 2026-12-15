"use client";
import { type FormEvent } from "react";
import type { SalonItem, Location } from "../../../../src/salon-stock/types";
import {
  formatAmount,
  formatMoment,
  locationLabel,
  normalizeName,
  parseQuantity,
} from "../../../../src/salon-stock/model";
import {
  addQuantity,
  buildRefillRows,
  checkRefill,
  patchRefillDraft,
  quedanMode,
  checkTransfer,
  MAX_REFILL_ROWS,
  formatSigned,
  linkedDestinations,
  linkSources,
  refillTotal,
  type CountResult,
  type OperationsSnapshot,
  type ProductLink,
  type RefillDraft,
  type RefillDraftMap,
  type RefillLine,
  type RefillRow,
  type StockObservation,
  isCountOnly,
  refillItemSlots,
} from "../../../../src/salon-stock/operations";

const unitLabel = (item: SalonItem) => (item.unit ? ` · ${item.unit}` : "");

/* ── Shift-end fridge count: blind entry ───────────────────────── */

export type CountDraftMap = Record<string, string>;

export function CountEntry({
  items,
  drafts,
  query,
  locked,
  onQuery,
  onChange,
  onReview,
}: {
  items: SalonItem[];
  drafts: CountDraftMap;
  query: string;
  locked: boolean;
  onQuery: (q: string) => void;
  onChange: (id: string, value: string) => void;
  onReview: (e: FormEvent) => void;
}) {
  const fridge = items.filter((i) => i.location === "fridge");
  const entered = fridge.filter((i) => (drafts[i.id] ?? "").trim() !== "");
  const invalid = entered.filter((i) => parseQuantity(drafts[i.id]) === null);
  const visible = fridge.filter((i) =>
    normalizeName(i.name).includes(normalizeName(query)),
  );
  const groups = Array.from(
    new Map(visible.map((i) => [i.category, i.category_label])).entries(),
  );
  return (
    <form className="salon-count" onSubmit={onReview}>
      <p className="salon-help salon-count-lede">
        Cuenta lo que ves en el refrigerador. Deja en blanco lo que no alcanzaste
        a contar; 0 también es un conteo.
      </p>
      <div className="salon-count-progress" aria-live="polite">
        <strong>
          {entered.length} de {fridge.length} ingresados
        </strong>
        <span>En blanco: {fridge.length - entered.length}</span>
        <div className="salon-count-bar" aria-hidden="true">
          <span
            style={{
              width: `${fridge.length ? (entered.length / fridge.length) * 100 : 0}%`,
            }}
          />
        </div>
      </div>
      <label htmlFor="salon-count-search" className="salon-visually-hidden">
        Buscar en el refrigerador
      </label>
      <input
        id="salon-count-search"
        className="salon-input"
        type="search"
        placeholder="Buscar en el refrigerador…"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
      <fieldset disabled={locked}>
        <legend className="salon-visually-hidden">Cantidades contadas</legend>
        {groups.map(([id, label]) => (
          <section className="salon-count-group" key={id}>
            <h3>
              <span>{label}</span>
              <span>Contado</span>
            </h3>
            {visible
              .filter((i) => i.category === id)
              .map((item) => {
                const value = drafts[item.id] ?? "";
                const bad = value.trim() !== "" && parseQuantity(value) === null;
                return (
                  <div
                    className={`salon-count-row${value.trim() ? " is-filled" : ""}${bad ? " is-invalid" : ""}`}
                    key={item.id}
                  >
                    <label htmlFor={`count-${item.id}`}>
                      <strong>{item.name}</strong>
                      <small>
                        {item.package_note || item.unit || "Unidad sin indicar"}
                      </small>
                    </label>
                    <input
                      id={`count-${item.id}`}
                      className="salon-input salon-count-input"
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="—"
                      aria-invalid={bad || undefined}
                      value={value}
                      onChange={(e) => onChange(item.id, e.target.value)}
                    />
                  </div>
                );
              })}
          </section>
        ))}
        {visible.length === 0 && (
          <p className="salon-help">No hay artículos con ese nombre.</p>
        )}
      </fieldset>
      <div className="salon-sticky-foot">
        {invalid.length > 0 && (
          <p className="salon-field-error" role="alert">
            Revisa {invalid.length === 1 ? "una cantidad" : `${invalid.length} cantidades`}:
            usa números desde 0 con hasta tres decimales.
          </p>
        )}
        <button
          className="stock-button salon-submit"
          disabled={locked || entered.length === 0 || invalid.length > 0}
        >
          {entered.length === 0
            ? "Ingresa al menos un conteo"
            : `Revisar ${entered.length} ${entered.length === 1 ? "conteo" : "conteos"}`}
        </button>
        <p className="salon-help">
          Al revisar, el sistema calcula la salida sin guardar nada todavía.
        </p>
      </div>
    </form>
  );
}

/* ── Review with observed outflow (server preview) ─────────────── */

export function CountReview({
  counts,
  locked,
  busy,
  onBack,
  onSave,
}: {
  counts: CountResult[];
  locked: boolean;
  busy: boolean;
  onBack: () => void;
  onSave: () => void;
}) {
  const discrepancies = counts.filter((c) => c.status === "discrepancy");
  return (
    <div className="salon-review">
      <p className="salon-help">
        Salida observada = conteo anterior + repuesto − contado ahora. No son
        ventas.
      </p>
      {discrepancies.length > 0 && (
        <div className="salon-exception" role="note">
          <strong>
            {discrepancies.length === 1
              ? "1 diferencia por revisar"
              : `${discrepancies.length} diferencias por revisar`}
          </strong>
          <p>
            Si te equivocaste al contar, vuelve a editar. Si el número es
            correcto, guárdalo: la diferencia queda marcada.
          </p>
        </div>
      )}
      <div className="salon-lanes" role="table" aria-label="Revisión del conteo">
        <div className="salon-lanes-head" role="row">
          <span role="columnheader">Artículo</span>
          <span role="columnheader">Antes</span>
          <span role="columnheader">Repuesto</span>
          <span role="columnheader">Ahora</span>
          <span role="columnheader">Salida</span>
        </div>
        {counts.map((c) => {
          const refill = refillTotal(c.movements);
          const prev = c.previous_observation;
          return (
            <div
              role="row"
              key={c.item.id}
              className={`salon-lane is-${c.status}`}
            >
              <div className="salon-lane-name" role="cell">
                <strong>{c.item.name}</strong>
                {c.status === "no_baseline" && (
                  <span className="salon-chip">Sin base</span>
                )}
                {c.status === "discrepancy" && (
                  <span className="salon-chip salon-chip--alert">Diferencia</span>
                )}
                <small>
                  {prev
                    ? `desde ${formatMoment(prev.observed_at)}`
                    : "primer conteo"}
                </small>
              </div>
              <span role="cell" aria-label="Antes">
                {prev ? formatAmount(prev.quantity) : "—"}
              </span>
              <span role="cell" aria-label="Repuesto" className={refill === "0" ? "is-muted" : ""}>
                {prev ? (refill === "0" ? "0" : "+" + formatAmount(refill)) : "—"}
              </span>
              <span role="cell" aria-label="Ahora">
                {formatAmount(c.observation.quantity)}
              </span>
              <strong role="cell" aria-label="Salida observada">
                {formatSigned(c.net_out)}
              </strong>
              {c.status === "discrepancy" && (
                <p className="salon-lane-note">
                  {c.net_out?.startsWith("-")
                    ? `Hay ${formatAmount(c.net_out.slice(1))} más de lo esperado.`
                    : "Hay movimientos sin clasificar entre conteos; la salida queda sin calcular."}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="salon-sticky-foot">
        <button
          className="stock-button salon-submit"
          disabled={locked}
          onClick={onSave}
        >
          {busy ? "Guardando…" : `Guardar ${counts.length === 1 ? "conteo" : `${counts.length} conteos`}`}
        </button>
        <button
          className="stock-text-button"
          disabled={locked}
          onClick={onBack}
        >
          Volver a editar el conteo
        </button>
        <p className="salon-help">
          Solo cambia el refrigerador. Bodega y Limpieza no se tocan.
        </p>
      </div>
    </div>
  );
}

/* ── Refill from Bodega (transfer) ─────────────────────────────── */

export type TransferDraft = {
  sourceId: string;
  destinationId: string;
  quantity: string;
};

export function TransferEditor({
  draft,
  items,
  operations,
  locked,
  onChange,
  onSubmit,
}: {
  draft: TransferDraft;
  items: SalonItem[];
  operations: OperationsSnapshot;
  locked: boolean;
  onChange: (p: Partial<TransferDraft>) => void;
  onSubmit: (e: FormEvent) => void;
}) {
  const sources = items
    .filter((i) => i.location === "storage")
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const source = sources.find((i) => i.id === draft.sourceId);
  // Fridge refills go through RefillEditor (count + transfer); this editor only feeds Limpieza.
  const allLinked = source
    ? linkedDestinations(source, items, operations.links)
    : [];
  const destinations = allLinked.filter((d) => d.location === "cleaning");
  const fridgeOnly = destinations.length === 0 && allLinked.length > 0;
  const destination =
    destinations.length === 1
      ? destinations[0]
      : destinations.find((i) => i.id === draft.destinationId);
  const check =
    source && destination && draft.quantity.trim()
      ? checkTransfer(source, destination, draft.quantity)
      : null;
  const insufficient = check && !check.ok && check.reason === "insufficient";
  return (
    <form onSubmit={onSubmit}>
      <fieldset disabled={locked}>
        <label htmlFor="transfer-source">Artículo de Bodega</label>
        <select
          id="transfer-source"
          className="salon-input"
          value={draft.sourceId}
          onChange={(e) =>
            onChange({ sourceId: e.target.value, destinationId: "", quantity: "" })
          }
        >
          <option value="">Elige qué sacaste de Bodega</option>
          {sources.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name} · hay {formatAmount(i.quantity)}
            </option>
          ))}
        </select>
        {source && destinations.length > 0 && (
          <p className="salon-help salon-help--ok">
            Vinculado{" "}
            {destinations.map((d) => locationLabel(d.location)).join(" y ")}
            {unitLabel(source)}
          </p>
        )}
        {source && destinations.length > 1 && (
          <>
            <label htmlFor="transfer-destination">¿A dónde lo pusiste?</label>
            <select
              id="transfer-destination"
              className="salon-input"
              value={draft.destinationId}
              onChange={(e) => onChange({ destinationId: e.target.value })}
            >
              <option value="">Elige destino</option>
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {locationLabel(d.location)} · {d.name}
                </option>
              ))}
            </select>
          </>
        )}
        {source && (
          <div className="salon-fromto">
            <div className={insufficient ? "is-alert" : ""}>
              <span>Sale de</span>
              <strong>Bodega</strong>
              <small>
                {source.quantity === null
                  ? "Sin conteo"
                  : `Hay ${formatAmount(source.quantity)}`}
              </small>
            </div>
            <span aria-hidden="true">→</span>
            <div className={destination ? "is-target" : "is-empty"}>
              <span>Entra a</span>
              <strong>
                {destination ? locationLabel(destination.location) : "Sin destino"}
              </strong>
              <small>
                {destination
                  ? `Hay ${formatAmount(destination.quantity)}`
                  : destinations.length
                    ? "Elige destino"
                    : "Falta vínculo confirmado"}
              </small>
            </div>
          </div>
        )}
        {source && fridgeOnly && (
          <p className="salon-help" role="note">
            Este artículo va al refrigerador. Usa «Reponer desde Bodega» en
            Refrigerador para contar lo que queda y reponer en un solo paso.
          </p>
        )}
        {source && destinations.length === 0 && !fridgeOnly && (
          <p className="salon-help" role="note">
            {operations.can_confirm_links
              ? "Este artículo de Bodega no tiene destino confirmado en Limpieza. Vincúlalo desde «Vínculos pendientes»."
              : "Este artículo de Bodega no tiene destino confirmado en Limpieza. Pídele a un encargado que lo vincule."}
          </p>
        )}
        {destination && (
          <>
            <label htmlFor="transfer-quantity">
              Cantidad repuesta{source?.unit ? ` · ${source.unit}` : ""}
            </label>
            <input
              id="transfer-quantity"
              className="salon-input salon-input--large"
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={insufficient || undefined}
              aria-describedby={insufficient ? "transfer-error" : undefined}
              value={draft.quantity}
              onChange={(e) => onChange({ quantity: e.target.value })}
            />
          </>
        )}
        {check && !check.ok && (
          <div id="transfer-error" className="salon-field-error" role="alert">
            {check.reason === "insufficient" ? (
              <>
                <strong>
                  Bodega tiene {formatAmount(check.available ?? null)}; pediste{" "}
                  {formatAmount(parseQuantity(draft.quantity))}.
                </strong>
                <p>
                  Repone hasta {formatAmount(check.available ?? null)}, o si en
                  Bodega hay más de lo que dice el sistema, avisa para que la
                  cuenten.{" "}
                  <button
                    type="button"
                    className="stock-text-button"
                    onClick={() => onChange({ quantity: check.available ?? "" })}
                  >
                    Usar {formatAmount(check.available ?? null)}
                  </button>
                </p>
              </>
            ) : check.reason === "unknown_source" ? (
              <p>Bodega no tiene conteo para este artículo. Cuenta Bodega primero.</p>
            ) : (
              <p>Usa una cantidad mayor que 0, con hasta tres decimales.</p>
            )}
          </div>
        )}
        {check?.ok && source && destination && (
          <div className="salon-pair" aria-live="polite">
            <div>
              <span>Bodega</span>
              <span>{formatAmount(source.quantity)}</span>
              <span aria-hidden="true">→</span>
              <strong>{formatAmount(check.sourceAfter)}</strong>
            </div>
            <div>
              <span>{locationLabel(destination.location)}</span>
              <span>{formatAmount(destination.quantity)}</span>
              <span aria-hidden="true">→</span>
              <strong>{formatAmount(check.destinationAfter)}</strong>
            </div>
          </div>
        )}
        <div className="salon-sticky-foot">
          <button className="stock-button salon-submit" disabled={!check?.ok}>
            Confirmar reposición
          </button>
          <p className="salon-help">
            {destination
              ? `Un solo movimiento: descuenta Bodega y suma a ${locationLabel(destination.location)}.`
              : "Mientras tanto puedes reponer otros artículos."}
          </p>
        </div>
      </fieldset>
    </form>
  );
}

/* ── Contar y reponer: count the fridge, optionally bring from Bodega ── */

const REFILL_ISSUE: Record<string, string> = {
  missing_before: "Anota cuántas quedan (0 si no queda ninguna) para poder reponer.",
  invalid_before: "Quedan: usa un número desde 0, con hasta tres decimales.",
  invalid_quantity: "Traes: usa un número desde 0, con hasta tres decimales.",
  unknown_source: "Bodega no tiene conteo para este artículo. Cuenta Bodega primero.",
  no_source: "Sin vínculo con Bodega: solo se guarda el conteo. Borra lo que traes.",
};

export function RefillEditor({
  lines,
  drafts,
  query,
  locked,
  canConfirmLinks,
  onQuery,
  onChange,
  onReview,
}: {
  lines: RefillLine[];
  drafts: RefillDraftMap;
  query: string;
  locked: boolean;
  canConfirmLinks: boolean;
  onQuery: (q: string) => void;
  onChange: (id: string, draft: RefillDraft) => void;
  onReview: (e: FormEvent) => void;
}) {
  const { rows, issues, overLimit } = buildRefillRows(drafts, lines);
  const usedSource = new Map(
    rows.flatMap((r) => (isCountOnly(r) ? [] : [[r.source_item_id, r.destination_item_id]])),
  );
  const counted = rows.length;
  const refilled = rows.filter((r) => !isCountOnly(r)).length;
  const unlinked = lines.filter((l) => !l.source).length;
  const visible = lines.filter((l) =>
    normalizeName(l.destination.name).includes(normalizeName(query)),
  );
  const groups = Array.from(
    new Map(
      visible.map((l) => [l.destination.category, l.destination.category_label]),
    ).entries(),
  );
  const total = counted + issues.length;
  return (
    <form className="salon-count salon-refill" onSubmit={onReview}>
      <p className="salon-help salon-count-lede">
        Cada producto parte de lo último registrado (Reg.). Si sigue igual, toca
        «Sin cambios»; si no, anota lo que cuentas. Si repones, anota cuántas
        traes de Bodega. Lo que no toques no se cuenta.
      </p>
      <div className="salon-count-progress" aria-live="polite">
        <strong>
          {counted} de {lines.length} contados
        </strong>
        <span>
          {refilled === 0
            ? "Sin reposición"
            : refilled === 1
              ? "1 con reposición"
              : `${refilled} con reposición`}
        </span>
        <div className="salon-count-bar" aria-hidden="true">
          <span
            style={{
              width: `${lines.length ? (counted / lines.length) * 100 : 0}%`,
            }}
          />
        </div>
      </div>
      <label htmlFor="salon-refill-search" className="salon-visually-hidden">
        Buscar en el refrigerador
      </label>
      <input
        id="salon-refill-search"
        className="salon-input"
        type="search"
        placeholder="Buscar en el refrigerador…"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
      <fieldset disabled={locked}>
        <legend className="salon-visually-hidden">Conteo y reposición</legend>
        {groups.map(([gid, label]) => (
          <section className="salon-count-group" key={gid}>
            <h3>
              <span>{label}</span>
            </h3>
            {visible
              .filter((l) => l.destination.category === gid)
              .map((line) => {
                const d = line.destination;
                const source = line.source;
                const draft = drafts[d.id];
                const check = checkRefill(line, draft);
                const duplicate =
                  check.state === "ok" &&
                  !!source &&
                  usedSource.get(source.id) !== d.id;
                const bad =
                  check.state !== "ok" &&
                  check.state !== "empty" &&
                  check.state !== "count";
                const errorId = `refill-error-${d.id}`;
                const regId = `refill-reg-${d.id}`;
                const mode = quedanMode(line, draft);
                const stale = check.state === "stale_saved";
                const savedLabel =
                  d.quantity === null ? "—" : formatAmount(d.quantity);
                const edit = (patch: Partial<RefillDraft>) =>
                  onChange(d.id, patchRefillDraft(line, draft, patch));
                const showQty = !!source || (draft?.quantity ?? "").trim() !== "";
                return (
                  <div
                    key={d.id}
                    className={`salon-refill-row${check.state !== "empty" ? " is-filled" : ""}${bad || duplicate ? " is-invalid" : ""}`}
                    data-quedan={mode}
                  >
                    <div className="salon-refill-name">
                      <div>
                        <strong>{d.name}</strong>
                        <small>
                          {source ? (
                            <>
                              En Bodega: {formatAmount(source.quantity)}
                              {source.unit ? ` ${source.unit}` : ""}
                            </>
                          ) : (
                            "Sin vínculo con Bodega · solo conteo"
                          )}
                        </small>
                      </div>
                      {mode === "typed" ? (
                        <button
                          type="button"
                          className="salon-refill-undo"
                          aria-label={`Deshacer: volver a lo registrado en ${d.name}`}
                          onClick={() => edit({ before: null, confirmed: false })}
                        >
                          Deshacer
                        </button>
                      ) : d.quantity !== null &&
                        (mode !== "implicit" || stale) ? (
                        <button
                          type="button"
                          className="salon-refill-confirm"
                          aria-pressed={mode === "confirmed" && !stale}
                          aria-label={`Sin cambios: quedan ${savedLabel} en ${d.name}`}
                          onClick={() =>
                            mode === "confirmed" && !stale
                              ? edit({ confirmed: false })
                              : edit({ confirmed: true, base: d.quantity })
                          }
                        >
                          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16">
                            <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="2" />
                          </svg>
                          Sin cambios
                        </button>
                      ) : null}
                    </div>
                    <label className="salon-refill-field">
                      <span>Quedan</span>
                      <span className="salon-refill-quedan">
                        <span className="salon-refill-reg" aria-hidden="true">
                          Reg. {savedLabel}
                        </span>
                        <input
                          className={`salon-input salon-count-input${mode === "saved" ? " is-saved" : ""}`}
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="—"
                          aria-invalid={
                            check.state === "missing_before" ||
                            check.state === "invalid_before" ||
                            stale ||
                            undefined
                          }
                          aria-describedby={bad ? `${regId} ${errorId}` : regId}
                          value={draft?.before ?? d.quantity ?? ""}
                          onFocus={(e) => {
                            if (mode !== "typed") e.currentTarget.select();
                          }}
                          onChange={(e) => edit({ before: e.target.value })}
                        />
                      </span>
                    </label>
                    <span id={regId} className="salon-visually-hidden">
                      {d.quantity === null
                        ? "Sin registro anterior."
                        : `Último registro: ${savedLabel}${d.unit ? ` ${d.unit}` : ""}.`}{" "}
                      {mode === "saved"
                        ? "Aún no se cuenta: toca «Sin cambios» o anota lo que cuentas."
                        : mode === "confirmed"
                          ? "Confirmado sin cambios."
                          : mode === "implicit"
                            ? "Se cuenta lo registrado porque repones."
                            : ""}
                    </span>
                    {showQty ? (
                      <label className="salon-refill-field">
                        <span>Traes de Bodega</span>
                        <input
                          className="salon-input salon-count-input"
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="—"
                          aria-invalid={
                            check.state === "invalid_quantity" ||
                            check.state === "insufficient" ||
                            check.state === "no_source" ||
                            undefined
                          }
                          aria-describedby={bad ? errorId : undefined}
                          value={draft?.quantity ?? ""}
                          onChange={(e) => edit({ quantity: e.target.value })}
                        />
                      </label>
                    ) : (
                      <div className="salon-refill-field salon-refill-field--none">
                        <span>Traes de Bodega</span>
                        <em>No se repone</em>
                      </div>
                    )}
                    <div className="salon-refill-after" aria-live="polite">
                      <span>Refrigerador queda</span>
                      <strong>
                        {check.state === "ok"
                          ? formatAmount(check.fridgeAfter)
                          : check.state === "count"
                            ? formatAmount(check.before)
                            : "—"}
                      </strong>
                    </div>
                    {(bad || duplicate) && (
                      <div id={errorId} className="salon-refill-issue" role="alert">
                        {duplicate ? (
                          "Este artículo de Bodega ya se repone en otra fila."
                        ) : check.state === "insufficient" ? (
                          <>
                            Bodega tiene {formatAmount(check.available)}; pediste{" "}
                            {formatAmount(parseQuantity(draft?.quantity ?? ""))}.{" "}
                            <button
                              type="button"
                              className="stock-text-button"
                              onClick={() => edit({ quantity: check.available })}
                            >
                              Usar {formatAmount(check.available)}
                            </button>
                          </>
                        ) : check.state === "stale_saved" ? (
                          <>
                            El registro cambió de{" "}
                            {check.was === null ? "—" : formatAmount(check.was)} a{" "}
                            {check.now === null ? "—" : formatAmount(check.now)} mientras
                            contabas. Toca «Sin cambios» o anota lo que cuentas.
                          </>
                        ) : (
                          REFILL_ISSUE[check.state]
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </section>
        ))}
        {lines.length === 0 && (
          <p className="salon-help">No hay productos en el refrigerador.</p>
        )}
        {lines.length > 0 && visible.length === 0 && (
          <p className="salon-help">No hay artículos con ese nombre.</p>
        )}
      </fieldset>
      {unlinked > 0 && (
        <p className="salon-help salon-refill-unlinked-note">
          {unlinked === 1
            ? "1 producto no tiene artículo de Bodega confirmado: se cuenta, pero no se repone desde aquí."
            : `${unlinked} productos no tienen artículo de Bodega confirmado: se cuentan, pero no se reponen desde aquí.`}{" "}
          {canConfirmLinks
            ? "Vincúlalos desde «Vínculos pendientes»."
            : "Pídele a un encargado que los vincule."}
        </p>
      )}
      <div className="salon-sticky-foot">
        {overLimit && (
          <p className="salon-field-error" role="alert">
            Máximo {MAX_REFILL_ROWS} productos por registro. Confirma estos y
            sigue con el resto.
          </p>
        )}
        {issues.length > 0 && (
          <p className="salon-field-error" role="alert">
            {issues.length === 1
              ? "Revisa el producto marcado antes de seguir."
              : `Revisa los ${issues.length} productos marcados antes de seguir.`}
          </p>
        )}
        <button
          className="stock-button salon-submit"
          disabled={locked || counted === 0 || issues.length > 0 || overLimit}
        >
          {total === 0
            ? "Cuenta al menos un producto"
            : `Revisar ${total === 1 ? "1 producto" : `${total} productos`}`}
        </button>
        <p className="salon-help">
          Al revisar, el sistema calcula la salida sin guardar nada todavía.
        </p>
      </div>
    </form>
  );
}

export function RefillReview({
  rows,
  counts,
  items,
  sourcesBefore,
  locked,
  busy,
  onBack,
  onConfirm,
}: {
  rows: RefillRow[];
  /** Server preview: counts[i] belongs to rows[i]; items are flattened per row. */
  counts: CountResult[];
  items: SalonItem[];
  /** Bodega balances shown before the refill, by source id. */
  sourcesBefore: Map<string, string | null>;
  locked: boolean;
  busy: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  const discrepancies = counts.filter((c) => c.status === "discrepancy");
  const slots = refillItemSlots(rows);
  const refilled = rows.filter((r) => !isCountOnly(r)).length;
  return (
    <div className="salon-review">
      <p className="salon-help">
        Salida observada = conteo anterior + repuesto − lo que quedaba ahora. No
        son ventas.
      </p>
      {discrepancies.length > 0 && (
        <div className="salon-exception" role="note">
          <strong>
            {discrepancies.length === 1
              ? "1 diferencia por revisar"
              : `${discrepancies.length} diferencias por revisar`}
          </strong>
          <p>
            Si te equivocaste al contar, vuelve a editar. Si el número es
            correcto, confirma: la diferencia queda marcada.
          </p>
        </div>
      )}
      <div
        className="salon-lanes salon-lanes--refill"
        role="table"
        aria-label="Revisión del conteo y la reposición"
      >
        <div className="salon-lanes-head" role="row">
          <span role="columnheader">Artículo</span>
          <span role="columnheader">Quedaban</span>
          <span role="columnheader">Traes</span>
          <span role="columnheader">Refri queda</span>
          <span role="columnheader">Bodega</span>
          <span role="columnheader">Salida</span>
        </div>
        {rows.map((row, i) => {
          const c = counts[i];
          const slot = slots[i];
          const source = slot.source === null ? null : items[slot.source];
          const fridge = items[slot.fridge];
          const prev = c.previous_observation;
          return (
            <div role="row" key={row.destination_item_id} className={`salon-lane is-${c.status}`}>
              <div className="salon-lane-name" role="cell">
                <strong>{fridge.name}</strong>
                {c.status === "no_baseline" && <span className="salon-chip">Sin base</span>}
                {c.status === "discrepancy" && (
                  <span className="salon-chip salon-chip--alert">Diferencia</span>
                )}
                <small>
                  {prev
                    ? `Último conteo ${formatAmount(prev.quantity)} · ${formatMoment(prev.observed_at)}`
                    : "Primer conteo: la salida se calcula desde el próximo"}
                </small>
              </div>
              <span role="cell" aria-label="Quedaban">
                {formatAmount(row.before_quantity)}
              </span>
              <span
                role="cell"
                aria-label="Traes"
                className={isCountOnly(row) ? "is-muted" : ""}
              >
                {isCountOnly(row) ? "—" : `+${formatAmount(row.quantity)}`}
              </span>
              <strong role="cell" aria-label="Refri queda">
                {formatAmount(fridge.quantity)}
              </strong>
              <span
                role="cell"
                aria-label="Bodega"
                className={source ? "salon-lane-pair" : "salon-lane-pair is-muted"}
              >
                {source
                  ? `${formatAmount(sourcesBefore.get(source.id) ?? null)} → ${formatAmount(source.quantity)}`
                  : "—"}
              </span>
              <strong role="cell" aria-label="Salida observada">
                {formatSigned(c.net_out)}
              </strong>
              {c.status === "discrepancy" && (
                <p className="salon-lane-note">
                  {c.net_out?.startsWith("-")
                    ? `Quedaban ${formatAmount(c.net_out.slice(1))} más de lo esperado.`
                    : "Hay movimientos sin clasificar entre conteos; la salida queda sin calcular."}
                </p>
              )}
            </div>
          );
        })}
      </div>
      <div className="salon-sticky-foot">
        <button className="stock-button salon-submit" disabled={locked} onClick={onConfirm}>
          {busy
            ? "Guardando…"
            : refilled === 0
              ? rows.length === 1
                ? "Guardar conteo"
                : `Guardar conteo de ${rows.length} productos`
              : `Confirmar ${rows.length === 1 ? "1 producto" : `${rows.length} productos`}`}
        </button>
        <button className="stock-text-button" disabled={locked} onClick={onBack}>
          Volver a editar
        </button>
        <p className="salon-help">
          {refilled === 0
            ? "Un solo registro: guarda lo que quedaba. Bodega y Limpieza no se tocan."
            : `Un solo registro: guarda lo que quedaba y, en ${refilled === 1 ? "1 producto" : `${refilled} productos`}, descuenta Bodega y suma al refrigerador.`}
        </p>
      </div>
    </div>
  );
}

/* ── Manager exception flow: link a destination to its Bodega item ── */

export type LinkDraft = { destinationId: string; sourceId: string; query: string };

export function LinkExceptions({
  exceptions,
  items,
  links,
  draft,
  locked,
  onChange,
  onConfirm,
}: {
  exceptions: SalonItem[];
  items: SalonItem[];
  links: ProductLink[];
  draft: LinkDraft;
  locked: boolean;
  onChange: (p: Partial<LinkDraft>) => void;
  onConfirm: (source: SalonItem, destination: SalonItem) => void;
}) {
  const destination = exceptions.find((i) => i.id === draft.destinationId);
  if (!destination) {
    if (exceptions.length === 0)
      return (
        <p className="salon-help salon-help--ok" role="status">
          Todos los productos del refrigerador y de limpieza tienen su artículo
          de Bodega confirmado.
        </p>
      );
    const groups = (["fridge", "cleaning"] as const)
      .map((loc) => [loc, exceptions.filter((i) => i.location === loc)] as const)
      .filter(([, list]) => list.length > 0);
    return (
      <div className="salon-links">
        <p className="salon-help salon-count-lede">
          Estos productos no se pueden reponer porque no tienen su artículo de
          Bodega confirmado. Los productos con el mismo nombre y unidad se
          vinculan solos; aquí quedan los que necesitan tu revisión.
        </p>
        {groups.map(([loc, list]) => (
          <section className="salon-count-group" key={loc}>
            <h3>
              <span>{locationLabel(loc)}</span>
              <span>{list.length}</span>
            </h3>
            <ul className="salon-link-list">
              {list.map((d) => (
                <li key={d.id}>
                  <div>
                    <strong>{d.name}</strong>
                    <small>{d.unit ?? "Unidad sin indicar"}</small>
                  </div>
                  <button
                    type="button"
                    className="stock-button stock-button--outline"
                    disabled={locked}
                    onClick={() => onChange({ destinationId: d.id, sourceId: "", query: "" })}
                  >
                    Buscar en Bodega
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    );
  }
  const { compatible, matches } = linkSources(destination, items, links, draft.query);
  const source = compatible.find((i) => i.id === draft.sourceId);
  const unit = destination.unit ?? "sin unidad";
  if (source)
    return (
      <div className="salon-links">
        <p className="salon-help">
          Confirma solo si es el mismo producto. Desde ahora, «Reponer desde
          Bodega» descontará este artículo de Bodega.
        </p>
        <div className="salon-fromto">
          <div>
            <span>Bodega</span>
            <strong>{source.name}</strong>
            <small>
              {source.unit ?? "Sin unidad"} · hay {formatAmount(source.quantity)}
            </small>
          </div>
          <span aria-hidden="true">→</span>
          <div className="is-target">
            <span>{locationLabel(destination.location)}</span>
            <strong>{destination.name}</strong>
            <small>{destination.unit ?? "Sin unidad"}</small>
          </div>
        </div>
        <div className="salon-sticky-foot">
          <button
            type="button"
            className="stock-button salon-submit"
            disabled={locked}
            onClick={() => onConfirm(source, destination)}
          >
            Confirmar vínculo
          </button>
          <button
            type="button"
            className="stock-text-button"
            disabled={locked}
            onClick={() => onChange({ sourceId: "" })}
          >
            Elegir otro artículo
          </button>
        </div>
      </div>
    );
  return (
    <div className="salon-links">
      <button
        type="button"
        className="stock-text-button"
        disabled={locked}
        onClick={() => onChange({ destinationId: "", sourceId: "", query: "" })}
      >
        ← Volver a vínculos pendientes
      </button>
      <p className="salon-current">
        {locationLabel(destination.location)} · <strong>{destination.name}</strong> ·{" "}
        {unit}
      </p>
      <label htmlFor="salon-link-search">Buscar en Bodega</label>
      <input
        id="salon-link-search"
        className="salon-input"
        type="search"
        autoComplete="off"
        placeholder="Nombre del artículo en Bodega…"
        value={draft.query}
        disabled={locked}
        onChange={(e) => onChange({ query: e.target.value })}
      />
      <p className="salon-help" aria-live="polite">
        {!(destination.unit ?? "").trim()
          ? "Este producto no tiene unidad de conteo. Registra su unidad antes de vincularlo."
          : compatible.length === 0
          ? `No hay artículos de Bodega disponibles contados en ${unit}. Créalo en Bodega con «Añadir artículo», eligiendo este mismo producto.`
          : `${matches.length} de ${compatible.length} artículos de Bodega contados en ${unit}.`}
      </p>
      <ul className="salon-link-list" aria-label="Artículos de Bodega compatibles">
        {matches.map((i) => (
          <li key={i.id}>
            <div>
              <strong>{i.name}</strong>
              <small>
                {i.unit ?? "Sin unidad"} · hay {formatAmount(i.quantity)}
              </small>
            </div>
            <button
              type="button"
              className="stock-button stock-button--outline"
              disabled={locked}
              onClick={() => onChange({ sourceId: i.id })}
            >
              Elegir
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ── External supply receipt (Bodega / Limpieza) ───────────────── */

export type ReceiptDraft = {
  location: Extract<Location, "storage" | "cleaning">;
  itemId: string;
  quantity: string;
  reference: string;
};

export function ReceiptEditor({
  draft,
  items,
  locked,
  onChange,
  onSubmit,
}: {
  draft: ReceiptDraft;
  items: SalonItem[];
  locked: boolean;
  onChange: (p: Partial<ReceiptDraft>) => void;
  onSubmit: (e: FormEvent) => void;
}) {
  const options = items
    .filter((i) => i.location === draft.location)
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const item = options.find((i) => i.id === draft.itemId);
  const q = parseQuantity(draft.quantity);
  const after = item ? addQuantity(item.quantity, draft.quantity) : null;
  return (
    <form onSubmit={onSubmit}>
      <p className="salon-help">
        Mercadería que llegó de afuera. No es una reposición.
      </p>
      <fieldset disabled={locked}>
        <span className="salon-label" id="receipt-location-label">
          ¿Dónde se guardó?
        </span>
        <div
          className="salon-modes"
          role="group"
          aria-labelledby="receipt-location-label"
        >
          {(["storage", "cleaning"] as const).map((loc) => (
            <button
              type="button"
              key={loc}
              aria-pressed={draft.location === loc}
              onClick={() => onChange({ location: loc, itemId: "" })}
            >
              {locationLabel(loc)}
            </button>
          ))}
        </div>
        <p className="salon-help">
          El refrigerador solo se llena reponiendo desde Bodega.
        </p>
        <label htmlFor="receipt-item">Artículo</label>
        <select
          id="receipt-item"
          className="salon-input"
          value={draft.itemId}
          onChange={(e) => onChange({ itemId: e.target.value })}
        >
          <option value="">Elige el artículo</option>
          {options.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        <div className="salon-split">
          <div>
            <label htmlFor="receipt-quantity">
              Cantidad{item?.unit ? ` · ${item.unit}` : ""}
            </label>
            <input
              id="receipt-quantity"
              className="salon-input salon-input--large"
              inputMode="decimal"
              autoComplete="off"
              value={draft.quantity}
              onChange={(e) => onChange({ quantity: e.target.value })}
            />
          </div>
          <div>
            <label htmlFor="receipt-reference">N° de guía o factura</label>
            <input
              id="receipt-reference"
              className="salon-input"
              maxLength={160}
              placeholder="Opcional · texto"
              value={draft.reference}
              onChange={(e) => onChange({ reference: e.target.value })}
            />
          </div>
        </div>
        {item && q !== null && q !== "0" && (
          <div className="salon-pair" aria-live="polite">
            <div>
              <span>{locationLabel(draft.location)}</span>
              <span>{formatAmount(item.quantity)}</span>
              <span aria-hidden="true">→</span>
              <strong>{after === null ? "—" : formatAmount(after)}</strong>
            </div>
          </div>
        )}
        {item && item.quantity === null && (
          <p className="salon-help">
            Este artículo aún no tiene conteo; el saldo quedará sin calcular.
          </p>
        )}
        <div className="salon-sticky-foot">
          <button
            className="stock-button salon-submit"
            disabled={!item || q === null || q === "0"}
          >
            Registrar ingreso
          </button>
          <p className="salon-help">
            Facturas y costos de cocina siguen en Compras cocina.
          </p>
        </div>
      </fieldset>
    </form>
  );
}

/* ── Fridge item detail + correction of a saved count ──────────── */

export function FridgeDetail({
  item,
  observations,
  locked,
  onCorrect,
  onHistory,
}: {
  item: SalonItem;
  observations: StockObservation[];
  locked: boolean;
  onCorrect: (o: StockObservation) => void;
  onHistory: () => void;
}) {
  const mine = observations
    .filter((o) => o.item_id === item.id)
    .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at));
  return (
    <>
      <p className="salon-current">
        Refrigerador · Saldo guardado:{" "}
        <strong>
          {formatAmount(item.quantity)}
          {item.unit ? " " + item.unit : ""}
        </strong>
      </p>
      {mine.length === 0 ? (
        <p className="salon-help">
          Sin conteo registrado. Se cuenta con «Contar refrigerador».
        </p>
      ) : (
        <ol className="salon-observations">
          {mine.slice(0, 5).map((o) => (
            <li key={o.id}>
              <div>
                <strong>{formatAmount(o.quantity)}</strong>
                <small>Contado {formatMoment(o.observed_at)}</small>
              </div>
              {o.can_correct && (
                <button
                  className="stock-text-button"
                  disabled={locked}
                  onClick={() => onCorrect(o)}
                >
                  Corregir conteo
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      <p className="salon-help">
        El refrigerador recibe stock solo con «Reponer desde Bodega», que
        también registra cuántas quedaban.
      </p>
      <button className="stock-text-button" disabled={locked} onClick={onHistory}>
        Ver historial del artículo
      </button>
    </>
  );
}

export type CorrectionDraft = { quantity: string; reason: string };

export function CorrectionEditor({
  item,
  observation,
  draft,
  locked,
  onChange,
  onSubmit,
}: {
  item: SalonItem;
  observation: StockObservation;
  draft: CorrectionDraft;
  locked: boolean;
  onChange: (p: Partial<CorrectionDraft>) => void;
  onSubmit: (e: FormEvent) => void;
}) {
  const q = parseQuantity(draft.quantity);
  return (
    <form onSubmit={onSubmit}>
      <p className="salon-help">
        Para un error al anotar. El conteo original queda en el historial.
      </p>
      <div className="salon-original">
        <span className="salon-kicker">Conteo que corriges</span>
        <div>
          <span>{formatMoment(observation.observed_at)}</span>
          <s>{formatAmount(observation.quantity)}</s>
        </div>
      </div>
      <fieldset disabled={locked}>
        <label htmlFor="correction-quantity">
          Cantidad correcta{item.unit ? ` · ${item.unit}` : ""}
        </label>
        <input
          id="correction-quantity"
          className="salon-input salon-input--large"
          inputMode="decimal"
          autoComplete="off"
          value={draft.quantity}
          onChange={(e) => onChange({ quantity: e.target.value })}
        />
        <label htmlFor="correction-reason">Motivo de la corrección *</label>
        <input
          id="correction-reason"
          className="salon-input"
          maxLength={1000}
          required
          placeholder="Ej. Anoté la fila equivocada"
          value={draft.reason}
          onChange={(e) => onChange({ reason: e.target.value })}
        />
        {q !== null && (
          <div className="salon-pair" aria-live="polite">
            <div>
              <span>Conteo</span>
              <span>{formatAmount(observation.quantity)}</span>
              <span aria-hidden="true">→</span>
              <strong>{formatAmount(q)}</strong>
            </div>
          </div>
        )}
        <div className="salon-sticky-foot">
          <button
            className="stock-button salon-submit"
            disabled={q === null || !draft.reason.trim()}
          >
            Guardar corrección
          </button>
          <p className="salon-help">
            La salida observada se recalcula en el servidor al guardar.
          </p>
        </div>
      </fieldset>
    </form>
  );
}
