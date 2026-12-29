import {
  formatDay,
  formatDuration,
  formatPunch,
  formatTime,
  liveTotals,
  type LocationStatus,
  type Shift
} from "../../../../src/staff/attendance";

const LOCATION_LABEL: Record<LocationStatus, string> = {
  captured: "Con ubicación",
  denied: "Sin permiso de ubicación",
  unavailable: "Ubicación no disponible"
};

/** One line for the person themselves: the review outcome, or where they were. */
export function locationLabel(shift: Shift): string {
  if (shift.review_status === "pending") return "Ubicación en revisión";
  if (shift.review_status === "approved") return "Ubicación aprobada";
  if (shift.review_status === "rejected") return "Ubicación rechazada";
  return shift.location_check === "inside" ? "En el local" : LOCATION_LABEL[shift.location_status];
}

function foundLabel(shift: Shift): string {
  if (shift.location_check === "inside") return "En el local";
  if (shift.location_check === "outside") return "Fuera del local";
  if (shift.location_check === "uncertain") return "Sin confirmar en el local";
  return LOCATION_LABEL[shift.location_status];
}

const REVIEW_LABEL = { pending: "En revisión", approved: "Aprobada", rejected: "Rechazada" };

/** `detailed` adds lunch times and separates the location found from its review. */
export function ShiftTable({
  shifts,
  elapsedMs,
  detailed = false,
  label
}: {
  shifts: Shift[];
  elapsedMs: number;
  detailed?: boolean;
  label?: string;
}) {
  return (
    <table role="table" className={`staff-table${detailed ? " is-detailed" : ""}`} aria-label={label}>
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
              <td role="cell" className="staff-table__day">
                {formatDay(shift.clock_in)}
              </td>
              <td role="cell" className="staff-table__hours">
                {formatTime(shift.clock_in)}–{shift.clock_out ? formatPunch(shift.clock_out, shift.clock_in) : "en curso"}
              </td>
              <td role="cell" className="staff-table__lunch">
                {/* Phones hide the column titles, and a bare duration says nothing. */}
                {shift.lunch_start && (
                  <span className="staff-table__cue" aria-hidden="true">
                    Colación{" "}
                  </span>
                )}
                {!shift.lunch_start
                  ? "Sin colación"
                  : detailed
                    ? `${formatPunch(shift.lunch_start, shift.clock_in)}–${
                        shift.lunch_end ? formatPunch(shift.lunch_end, shift.clock_in) : "en curso"
                      } · ${formatDuration(totals.lunch)}`
                    : formatDuration(totals.lunch)}
              </td>
              <td role="cell" className="staff-table__location">
                {!detailed ? (
                  locationLabel(shift)
                ) : (
                  <>
                    {foundLabel(shift)}
                    {shift.review_status !== "not_required" && (
                      <>
                        {" · "}
                        <span className={`is-${shift.review_status}`}>{REVIEW_LABEL[shift.review_status]}</span>
                      </>
                    )}
                  </>
                )}
              </td>
              <td role="cell" className="staff-table__worked">
                {formatDuration(totals.worked)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
