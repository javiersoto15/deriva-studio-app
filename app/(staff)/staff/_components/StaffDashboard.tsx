"use client";

import { useEffect, useRef, useState } from "react";
import {
  formatDay,
  formatDuration,
  formatLongDay,
  formatPunch,
  formatTime,
  liveTotals,
  openShift,
  roleLabel,
  shiftPhase,
  stockLinks,
  type Attendance,
  type LocationStatus,
  type PunchAction,
  type Shift,
  type ShiftPhase
} from "../../../../src/staff/attendance";
import type { AttendanceState } from "../../../../src/staff/session";
import { LocationReview, REVIEW_ID, type ReviewControls } from "./LocationReview";

const LONG_SHIFT_SECONDS = 16 * 3600;

const PHASE_TITLE: Record<ShiftPhase, string> = {
  off: "Fuera de turno",
  working: "En turno",
  lunch: "En colación",
  after_lunch: "En turno"
};

const PUNCH_NAME: Record<PunchAction, string> = {
  clock_in: "tu entrada",
  lunch_start: "tu salida a colación",
  lunch_end: "tu vuelta de colación",
  clock_out: "tu salida"
};

const LOCATION_LABEL: Record<LocationStatus, string> = {
  captured: "Con ubicación",
  denied: "Sin permiso de ubicación",
  unavailable: "Ubicación no disponible"
};

function locationLabel(shift: Shift): string {
  if (shift.review_status === "pending") return "Ubicación en revisión";
  if (shift.review_status === "approved") return "Ubicación aprobada";
  if (shift.review_status === "rejected") return "Ubicación rechazada";
  return shift.location_check === "inside" ? "En el local" : LOCATION_LABEL[shift.location_status];
}

function pendingReason(shift: Shift): string {
  if (shift.location_check === "outside") return "El navegador te ubicó fuera del local.";
  if (shift.location_check === "uncertain") return "La lectura no alcanza para confirmar que estabas en el local.";
  return shift.location_status === "denied"
    ? "No compartiste tu ubicación."
    : "El navegador no pudo leer tu ubicación.";
}

type Props = {
  state: AttendanceState;
  /** Present only for managers and owners. */
  review?: ReviewControls;
  email: string;
  /** The account can enter with Google, which anyone can do without being staff. */
  google?: boolean;
  elapsedMs: number;
  onPunch: (action: PunchAction) => void;
  onRetry: () => void;
  onRefresh: () => void;
  onLeave: () => void;
};

export function StaffDashboard(props: Props) {
  const { state } = props;

  if (state.load === "forbidden") {
    return (
      <main className="stock-screen-message">
        <h1>{props.google ? "Esta cuenta de Google no tiene acceso al staff." : "Esta cuenta no registra jornada."}</h1>
        <p>
          {props.email && (
            <>
              Entraste como <strong>{props.email}</strong>.{" "}
            </>
          )}
          {props.google
            ? "Entrar con Google no crea un perfil de staff. Usa tu cuenta de staff o pide a un encargado que revise tu acceso."
            : "Pide a un encargado que revise tu rol, o entra con otra cuenta."}
        </p>
        <button type="button" className="stock-button stock-button--outline" onClick={props.onLeave}>
          Entrar con otra cuenta
        </button>
      </main>
    );
  }

  if (!state.attendance) {
    return state.load === "error" ? (
      <main className="stock-screen-message" role="alert">
        <h1>No pudimos cargar tu jornada.</h1>
        <p>Revisa la conexión e inténtalo de nuevo. Lo que ya marcaste no se pierde.</p>
        <button type="button" className="stock-button stock-button--outline" onClick={props.onRefresh}>
          Volver a intentar
        </button>
      </main>
    ) : (
      <p className="stock-status-line" role="status">
        Cargando tu jornada…
      </p>
    );
  }

  return <Ready {...props} attendance={state.attendance} />;
}

function Ready({ state, review, attendance, elapsedMs, onPunch, onRetry, onRefresh }: Props & { attendance: Attendance }) {
  const now = Date.parse(attendance.now) + elapsedMs;
  const shift = openShift(attendance);
  const links = stockLinks(attendance.role);
  const role = roleLabel(attendance.role);

  return (
    <main className="staff-main">
      <div className="staff-heading">
        <h1>Mi jornada</h1>
        <p className="stock-heading__meta">
          {[attendance.name, role, formatLongDay(now)].filter(Boolean).join(" · ")}
        </p>
      </div>

      {review && review.state.items.length > 0 && (
        <a href={`#${REVIEW_ID}`} className="staff-review-link">
          {review.state.items.length === 1
            ? "1 ubicación por revisar"
            : `${review.state.items.length} ubicaciones por revisar`}
          <span aria-hidden="true">↓</span>
        </a>
      )}

      {state.stale && (
        <div className="stock-banner" role="alert">
          <span>
            <strong>Sin conexión.</strong> Mostramos lo leído a las {formatTime(attendance.now)}.
          </span>
          <button type="button" className="stock-text-button" onClick={onRefresh} disabled={state.phase !== "idle"}>
            Actualizar
          </button>
        </div>
      )}

      <div className="staff-columns">
        <div>
          <CurrentShift
            state={state}
            shift={shift}
            now={now}
            elapsedMs={elapsedMs}
            onPunch={onPunch}
            onRetry={onRetry}
            onRefresh={onRefresh}
          />
          {links.length > 0 && (
            <nav className="staff-links" aria-labelledby="staff-links-title">
              <h2 id="staff-links-title" className="staff-label">
                Inventario
              </h2>
              <ul>
                {links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>
                      {link.label}
                      <span aria-hidden="true">→</span>
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        <div className="staff-records">
          {review && <LocationReview {...review} />}
          <History shifts={attendance.shifts} elapsedMs={elapsedMs} />
        </div>
      </div>
    </main>
  );
}

function CurrentShift({
  state,
  shift,
  now,
  elapsedMs,
  onPunch,
  onRetry,
  onRefresh
}: {
  state: AttendanceState;
  shift: Shift | null;
  now: number;
  elapsedMs: number;
  onPunch: (action: PunchAction) => void;
  onRetry: () => void;
  onRefresh: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const busy = state.phase !== "idle";
  const phase = shiftPhase(shift);
  const totals = shift ? liveTotals(shift, elapsedMs) : null;

  // The pressed button is replaced once a punch settles; keep focus in place.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy) titleRef.current?.focus();
    wasBusy.current = busy;
  }, [busy]);
  useEffect(() => setConfirming(false), [phase, busy]);

  const progress =
    state.phase === "locating" ? "Pidiendo tu ubicación…" : state.phase === "sending" ? "Registrando…" : "";

  return (
    <section className="staff-shift" aria-labelledby="staff-shift-title">
      <h2 id="staff-shift-title" ref={titleRef} tabIndex={-1} className="staff-label">
        {PHASE_TITLE[phase]}
      </h2>

      {shift && totals && (
        <>
          <p className="staff-total">
            <strong>{formatDuration(phase === "lunch" ? totals.lunch : totals.worked)}</strong>
            <span>
              {phase === "lunch"
                ? `de colación · ${formatDuration(totals.worked)} trabajados`
                : `trabajados${shift.lunch_start ? `, sin contar ${formatDuration(totals.lunch)} de colación` : ""}`}
            </span>
          </p>
          <dl className="staff-punches">
            <Punch label="Entrada" at={shift.clock_in} now={now} />
            <Punch label="Colación" at={shift.lunch_start} now={now} />
            <Punch label="Vuelta" at={shift.lunch_end} now={now} />
          </dl>
          <EntryLocation shift={shift} />
          {now - Date.parse(shift.clock_in) > LONG_SHIFT_SECONDS * 1000 && (
            <p className="stock-callout">
              <strong>Este turno lleva más de 16 horas abierto.</strong>
              <span>Si olvidaste marcar tu salida, avisa a un encargado antes de cerrarlo.</span>
            </p>
          )}
        </>
      )}

      <div aria-live="polite" className="staff-notice">
        {progress && <p className="stock-visually-hidden">{progress}</p>}
        {state.notice && <p className={`staff-notice__text is-${state.notice.tone}`}>{state.notice.text}</p>}
      </div>

      {state.unconfirmed ? (
        <div className="stock-callout" role="alert">
          <strong>No sabemos si {PUNCH_NAME[state.unconfirmed.action]} quedó registrada.</strong>
          <span>Reintenta con conexión. No se duplica, y la hora es la que recibe el servidor.</span>
          <div className="staff-actions">
            <button type="button" className="stock-button" onClick={onRetry} disabled={busy}>
              {busy ? progress : "Reintentar"}
            </button>
            <button
              type="button"
              className="stock-button stock-button--outline"
              onClick={onRefresh}
              disabled={busy}
            >
              Ver mi registro
            </button>
          </div>
        </div>
      ) : phase === "off" ? (
        <>
          <p id="staff-location-note" className="staff-location">
            <strong>Tu ubicación, solo al marcar entrada.</strong> El navegador la lee una vez, con un margen de error, y
            no te seguimos durante el turno. Si estás fuera del local, la lectura es imprecisa o no la compartes, tu
            entrada se registra igual y un encargado revisa la ubicación. Es un piloto interno: borramos las coordenadas
            y su precisión a los 45 días.
          </p>
          <div className="staff-actions">
            <button
              type="button"
              className="stock-button"
              aria-describedby="staff-location-note"
              onClick={() => onPunch("clock_in")}
              disabled={busy}
            >
              {progress || "Marcar entrada"}
            </button>
          </div>
        </>
      ) : confirming ? (
        <div className="stock-callout" role="group" aria-labelledby="staff-confirm-title">
          <strong id="staff-confirm-title">¿Terminar tu turno ahora?</strong>
          <span>
            {phase === "working"
              ? "Este turno no tiene colación registrada. Después de la salida no se puede agregar."
              : "Después de la salida, este turno queda cerrado."}
          </span>
          <div className="staff-actions">
            <button type="button" className="stock-button" autoFocus onClick={() => onPunch("clock_out")}>
              Confirmar salida
            </button>
            <button type="button" className="stock-button stock-button--outline" onClick={() => setConfirming(false)}>
              Seguir en turno
            </button>
          </div>
        </div>
      ) : (
        <div className="staff-actions">
          {phase === "lunch" ? (
            <button type="button" className="stock-button" onClick={() => onPunch("lunch_end")} disabled={busy}>
              {progress || "Volver de colación"}
            </button>
          ) : (
            <>
              {phase === "working" && (
                <button type="button" className="stock-button" onClick={() => onPunch("lunch_start")} disabled={busy}>
                  {progress || "Salir a colación"}
                </button>
              )}
              <button
                type="button"
                className={`stock-button${phase === "working" ? " stock-button--outline" : ""}`}
                onClick={() => setConfirming(true)}
                disabled={busy}
              >
                {phase === "after_lunch" && progress ? progress : "Marcar salida"}
              </button>
            </>
          )}
        </div>
      )}
      {phase === "lunch" && !state.unconfirmed && (
        <p className="staff-hint">Para marcar tu salida, primero vuelve de colación.</p>
      )}
    </section>
  );
}

function EntryLocation({ shift }: { shift: Shift }) {
  if (shift.review_status === "pending") {
    return (
      <div className="staff-location-state">
        <strong>Ubicación en revisión</strong>
        <span>{pendingReason(shift)} Tu entrada ya está registrada y tus horas siguen corriendo.</span>
      </div>
    );
  }
  if (shift.review_status === "rejected") {
    return (
      <div className="staff-location-state">
        <strong>Ubicación rechazada</strong>
        <span>Tu entrada y tus horas siguen registradas. Si tienes dudas, habla con un encargado.</span>
      </div>
    );
  }
  return <p className="staff-hint">Entrada: {locationLabel(shift).toLocaleLowerCase("es-CL")}.</p>;
}

function Punch({ label, at, now }: { label: string; at?: string; now: number }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{at ? <time dateTime={at}>{formatPunch(at, now)}</time> : <span aria-label="Sin registrar">—</span>}</dd>
    </div>
  );
}

function History({ shifts, elapsedMs }: { shifts: Shift[]; elapsedMs: number }) {
  return (
    <section className="staff-history" aria-labelledby="staff-history-title">
      <h2 id="staff-history-title" className="staff-label">
        Turnos recientes
      </h2>
      {shifts.length === 0 ? (
        <p className="staff-hint">Todavía no tienes turnos. Tu primera entrada aparecerá aquí.</p>
      ) : (
        <table role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader">Día</th>
              <th role="columnheader">Horario</th>
              <th role="columnheader">Colación</th>
              <th role="columnheader">Ubicación</th>
              <th role="columnheader">Trabajado</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {shifts.map((shift) => {
              const totals = liveTotals(shift, elapsedMs);
              return (
                <tr role="row" key={shift.clock_in}>
                  <td role="cell" className="staff-history__day">
                    {formatDay(shift.clock_in)}
                  </td>
                  <td role="cell" className="staff-history__hours">
                    {formatTime(shift.clock_in)}–{shift.clock_out ? formatPunch(shift.clock_out, shift.clock_in) : "en curso"}
                  </td>
                  <td role="cell" className="staff-history__lunch">
                    {shift.lunch_start ? formatDuration(totals.lunch) : "Sin colación"}
                  </td>
                  <td role="cell" className="staff-history__location">
                    {locationLabel(shift)}
                  </td>
                  <td role="cell" className="staff-history__worked">
                    {formatDuration(totals.worked)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {shifts.length > 0 && (
        <p className="staff-hint">
          Horas de Santiago. El tiempo trabajado no incluye colación.
          {shifts.some(({ review_status }) => review_status === "pending" || review_status === "rejected") &&
            " La revisión de ubicación no borra entradas ni cambia horas."}
        </p>
      )}
    </section>
  );
}
