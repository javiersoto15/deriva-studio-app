"use client";

import { useId, useState } from "react";
import {
  addMonths,
  formatDuration,
  formatMonth,
  formatPunch,
  formatTime,
  liveTotals,
  LONG_SHIFT_SECONDS,
  shiftPhase
} from "../../../../src/staff/attendance";
import type { TeamMember, TeamState } from "../../../../src/staff/team";
import { ShiftTable } from "./ShiftTable";

export type TeamControls = {
  state: TeamState;
  /** The café's current month. */
  currentMonth: string;
  elapsedMs: number;
  onMonth: (month: string) => void;
  onRefresh: () => void;
};

export function TeamRoster({
  state,
  currentMonth,
  elapsedMs,
  onMonth,
  onRefresh,
  reviewHref
}: TeamControls & { reviewHref: string }) {
  const [personId, setPersonId] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const id = useId();
  const month = state.month || currentMonth;
  const team = state.team;
  const person = team?.staff.find((member) => member.id === personId);
  const shown = person ? [person] : (team?.staff ?? []);
  const withShifts = shown.filter((member) => member.shifts.length > 0);
  const allOpen = withShifts.length > 0 && withShifts.every((member) => open.has(member.id));
  const pending = shown.reduce(
    (sum, member) => sum + member.shifts.filter((shift) => shift.review_status === "pending").length,
    0
  );

  function toggle(memberId: string) {
    const next = new Set(open);
    if (!next.delete(memberId)) next.add(memberId);
    setOpen(next);
  }

  if (state.load === "forbidden")
    return <p className="staff-hint">Tu cuenta ya no puede ver la jornada del equipo.</p>;

  return (
    <div className="staff-team">
      <div className="staff-team__controls">
        <div className="staff-month" role="group" aria-label="Mes">
          <button type="button" aria-label="Mes anterior" onClick={() => onMonth(addMonths(month, -1))}>
            ←
          </button>
          <span aria-live="polite">{formatMonth(month)}</span>
          <button
            type="button"
            aria-label="Mes siguiente"
            onClick={() => onMonth(addMonths(month, 1))}
            disabled={month >= currentMonth}
          >
            →
          </button>
        </div>
        <div className="staff-person">
          <label htmlFor={`${id}-person`}>Persona</label>
          <select
            id={`${id}-person`}
            value={person ? personId : ""}
            onChange={(event) => setPersonId(event.target.value)}
            disabled={!team}
          >
            <option value="">Todo el equipo</option>
            {team?.staff.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.stale && team && (
        <div className="stock-banner" role="alert">
          <span>
            <strong>Sin conexión.</strong> Mostramos lo leído a las {formatTime(team.now)}.
          </span>
          <button type="button" className="stock-text-button" onClick={onRefresh}>
            Actualizar
          </button>
        </div>
      )}

      {!team ? (
        state.load === "error" ? (
          <div className="staff-review__error" role="alert">
            <p className="staff-hint">No pudimos cargar la jornada del equipo.</p>
            <button type="button" className="stock-text-button" onClick={onRefresh}>
              Volver a intentar
            </button>
          </div>
        ) : (
          <p className="staff-hint" role="status">
            Cargando la jornada del equipo…
          </p>
        )
      ) : (
        <>
          <div className="staff-team__bar">
            <p className="staff-hint">
              {pending === 0 ? (
                "Sin ubicaciones en revisión este mes."
              ) : (
                <>
                  {pending === 1 ? "1 entrada con ubicación en revisión." : `${pending} entradas con ubicación en revisión.`}{" "}
                  <a href={reviewHref}>Ver por revisar</a>
                </>
              )}
            </p>
            {!person && withShifts.length > 0 && (
              <button
                type="button"
                className="stock-text-button"
                onClick={() => setOpen(allOpen ? new Set() : new Set(withShifts.map((member) => member.id)))}
              >
                {allOpen ? "Cerrar todos" : "Ver todos los turnos"}
              </button>
            )}
          </div>
          {shown.length === 0 ? (
            <p className="staff-hint">No hay personas activas en el equipo.</p>
          ) : (
            <ul className="staff-team__list">
              {shown.map((member) => (
                <Member
                  key={member.id}
                  member={member}
                  now={Date.parse(team.now) + elapsedMs}
                  elapsedMs={elapsedMs}
                  open={person !== undefined || open.has(member.id)}
                  onToggle={person ? undefined : () => toggle(member.id)}
                />
              ))}
            </ul>
          )}
          <div className="staff-team__bar staff-team__foot">
            <p className="staff-hint">
              Horas de Santiago. Cada turno cuenta en el mes de su entrada y sin colación. La revisión de ubicación no
              borra entradas ni cambia horas. Leído a las {formatTime(team.now)}.
            </p>
            <button type="button" className="stock-text-button" onClick={onRefresh}>
              Actualizar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function presence(member: TeamMember, now: number): string {
  const shift = member.shifts.find((entry) => !entry.clock_out);
  if (!shift) return "";
  const since = formatPunch(shift.clock_in, now);
  if (now - Date.parse(shift.clock_in) > LONG_SHIFT_SECONDS * 1000) return `Sin salida desde ${since}`;
  return shiftPhase(shift) === "lunch" ? "En colación" : `En turno desde ${since}`;
}

function Member({
  member,
  now,
  elapsedMs,
  open,
  onToggle
}: {
  member: TeamMember;
  now: number;
  elapsedMs: number;
  open: boolean;
  onToggle?: () => void;
}) {
  const panel = useId();
  const { shifts } = member;
  const worked = shifts.reduce((sum, shift) => sum + liveTotals(shift, elapsedMs).worked, 0);
  const pending = shifts.filter((shift) => shift.review_status === "pending").length;
  const summary = (
    <>
      <span className="staff-team__name">{member.name}</span>
      <span className="staff-team__status">
        {[presence(member, now), pending > 0 && `${pending} en revisión`].filter(Boolean).join(" · ")}
      </span>
      <span className="staff-team__count">
        {shifts.length === 0 ? "Sin turnos registrados" : shifts.length === 1 ? "1 turno" : `${shifts.length} turnos`}
      </span>
      <span className="staff-team__total">{shifts.length > 0 && formatDuration(worked)}</span>
    </>
  );

  return (
    <li>
      {onToggle && shifts.length > 0 ? (
        <button type="button" className="staff-team__row" aria-expanded={open} aria-controls={panel} onClick={onToggle}>
          {summary}
          <span className="staff-team__mark" aria-hidden="true">
            {open ? "−" : "+"}
          </span>
        </button>
      ) : (
        <div className={`staff-team__row${shifts.length === 0 ? " is-empty" : ""}`}>{summary}</div>
      )}
      {shifts.length > 0 && (
        <div id={panel} hidden={!open} className="staff-team__shifts">
          {open && <ShiftTable shifts={shifts} elapsedMs={elapsedMs} detailed label={`Turnos de ${member.name}`} />}
        </div>
      )}
    </li>
  );
}
