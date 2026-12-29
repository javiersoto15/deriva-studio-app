"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { formatDay, formatTime } from "../../../../src/staff/attendance";
import {
  formatMeters,
  QUEUE_LIMIT,
  REASON_LIMIT,
  type LocationException,
  type ReviewDecision,
  type ReviewState
} from "../../../../src/staff/review";

export type ReviewControls = {
  state: ReviewState;
  onDecide: (id: string, decision: ReviewDecision, reason: string) => void;
  onRefresh: () => void;
};

export const REVIEW_ID = "revision-ubicaciones";

function finding(item: LocationException): string {
  switch (item.location_check) {
    case "outside":
      return "Fuera del local";
    case "uncertain":
      return "Sin confirmar en el local";
    case "inside":
      return "En el local";
    case "unavailable":
      return item.location_status === "denied" ? "No compartió su ubicación" : "Sin lectura de ubicación";
  }
}

function measurement(item: LocationException): string {
  return [
    item.distance_m !== undefined && `a unos ${formatMeters(item.distance_m)}`,
    item.accuracy_m !== undefined && `margen ±${formatMeters(item.accuracy_m)}`
  ]
    .filter(Boolean)
    .join(", ");
}

export function LocationReview({ state, onDecide, onRefresh }: ReviewControls) {
  const [openId, setOpenId] = useState<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  // A settled entry leaves the list with its focused button; keep focus here.
  const deciding = state.deciding?.id ?? null;
  const previous = useRef(deciding);
  useEffect(() => {
    if (previous.current && !deciding && !state.items.some((item) => item.id === previous.current))
      titleRef.current?.focus();
    previous.current = deciding;
  }, [deciding, state.items]);

  if (state.load === "forbidden") return null;

  return (
    <section id={REVIEW_ID} className="staff-review" aria-labelledby="staff-review-title">
      <h2 id="staff-review-title" ref={titleRef} tabIndex={-1} className="staff-label">
        Ubicaciones por revisar{state.items.length > 0 ? ` · ${state.items.length}` : ""}
      </h2>
      <div aria-live="polite" className="staff-notice">
        {state.notice && <p className={`staff-notice__text is-${state.notice.tone}`}>{state.notice.text}</p>}
      </div>
      {state.stale && (
        <div className="stock-banner" role="alert">
          <span>
            <strong>Sin conexión.</strong> Esta lista puede estar desactualizada.
          </span>
          <button type="button" className="stock-text-button" onClick={onRefresh}>
            Actualizar
          </button>
        </div>
      )}
      {state.load === "loading" ? (
        <p className="staff-hint" role="status">
          Cargando ubicaciones…
        </p>
      ) : state.load === "error" ? (
        <div className="staff-review__error" role="alert">
          <p className="staff-hint">No pudimos cargar las ubicaciones por revisar.</p>
          <button type="button" className="stock-text-button" onClick={onRefresh}>
            Volver a intentar
          </button>
        </div>
      ) : state.items.length === 0 ? (
        <p className="staff-hint">No hay ubicaciones por revisar. Las tuyas las revisa otra persona.</p>
      ) : (
        <>
          <p className="staff-hint">
            Revisas solo la ubicación: la entrada y las horas quedan registradas en ambos casos. El navegador estima la
            distancia y puede equivocarse.
          </p>
          <ul>
            {state.items.map((item) => (
              <Entry
                key={item.id}
                item={item}
                open={openId === item.id}
                deciding={state.deciding?.id === item.id ? state.deciding.decision : null}
                locked={state.deciding !== null}
                failure={state.failure?.id === item.id ? state.failure.text : ""}
                onToggle={() => setOpenId((current) => (current === item.id ? null : item.id))}
                onDecide={(decision, reason) => onDecide(item.id, decision, reason)}
              />
            ))}
          </ul>
          {state.items.length >= QUEUE_LIMIT && (
            <p className="staff-hint">Mostramos las {QUEUE_LIMIT} más antiguas. Al revisarlas aparecen las siguientes.</p>
          )}
        </>
      )}
    </section>
  );
}

function Entry(props: {
  item: LocationException;
  open: boolean;
  deciding: ReviewDecision | null;
  locked: boolean;
  failure: string;
  onToggle: () => void;
  onDecide: (decision: ReviewDecision, reason: string) => void;
}) {
  const { item, open, deciding, locked } = props;
  const [reason, setReason] = useState("");
  const [missing, setMissing] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const measured = measurement(item);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reason.trim()) {
      setMissing(true);
      reasonRef.current?.focus();
      return;
    }
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    if (submitter?.value === "approved" || submitter?.value === "rejected") props.onDecide(submitter.value, reason);
  }

  return (
    <li>
      <div className="staff-review__entry">
        <div>
          <p className="staff-review__name">{item.name}</p>
          <p className="staff-review__time">
            <time dateTime={item.clock_in}>
              Entrada {formatDay(item.clock_in)} {formatTime(item.clock_in)}
            </time>
          </p>
          <p className="staff-review__finding">
            <strong>{finding(item)}</strong>
            {measured && ` · ${measured}`}
          </p>
        </div>
        <button
          type="button"
          className="stock-button stock-button--outline"
          aria-expanded={open}
          aria-controls={`${id}-form`}
          aria-label={`${open ? "Cerrar" : "Revisar"} ubicación de ${item.name}`}
          onClick={props.onToggle}
          disabled={locked}
        >
          {open ? "Cerrar" : "Revisar"}
        </button>
      </div>
      <form id={`${id}-form`} hidden={!open} onSubmit={submit} noValidate>
        <label htmlFor={`${id}-reason`}>Motivo</label>
        <textarea
          id={`${id}-reason`}
          ref={reasonRef}
          rows={3}
          required
          maxLength={REASON_LIMIT}
          value={reason}
          disabled={locked}
          aria-invalid={missing}
          aria-describedby={`${id}-help ${id}-error`}
          onChange={(event) => {
            setReason(event.target.value);
            setMissing(false);
          }}
        />
        <p id={`${id}-help`} className="staff-hint staff-review__help">
          <span>{item.name} verá el resultado, no este motivo. No anotes direcciones ni datos personales. La decisión no se puede cambiar.</span>
          <span>
            {reason.length}/{REASON_LIMIT}
          </span>
        </p>
        <div id={`${id}-error`} aria-live="assertive">
          {(missing || props.failure) && (
            <p className="stock-inline-error">{missing ? "Escribe un motivo para aprobar o rechazar." : props.failure}</p>
          )}
        </div>
        <div className="staff-actions">
          <button type="submit" value="approved" className="stock-button" disabled={locked}>
            {deciding === "approved" ? "Guardando…" : "Aprobar ubicación"}
          </button>
          <button type="submit" value="rejected" className="stock-button stock-button--outline" disabled={locked}>
            {deciding === "rejected" ? "Guardando…" : "Rechazar ubicación"}
          </button>
        </div>
      </form>
    </li>
  );
}
