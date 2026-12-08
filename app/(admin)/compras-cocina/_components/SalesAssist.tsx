"use client";
// Bulk helpers for the SumUp review: one decision per day or per rate instead
// of one per row. Each applies only to rows that are still empty.
import { useState } from "react";
import { fondoOptions, parseFeeRate, type DayMenu } from "../../../../src/kitchen-purchasing/autoassign";
import { dateLabel } from "../../../../src/kitchen-purchasing/format";
import type { SalesLine } from "../../../../src/kitchen-purchasing/types";
import { Field } from "./ui";

const es = new Intl.NumberFormat("es-CL");
const plural = (n: number, one: string, many: string) => `${es.format(n)} ${n === 1 ? one : many}`;

export type DayRow = {
  date: string;
  sales: number;
  /** Executive sales of that day still without a fondo. */
  missingFondo: SalesLine[];
  /** Sales whose entrada/queque came from the day's menu. */
  autoFilled: number;
  menu: DayMenu | "loading" | "error";
};

export function ExecutiveDays({
  rows,
  onApplyFondo,
  onRetry,
}: {
  rows: DayRow[];
  onApplyFondo: (date: string, option: string) => void;
  onRetry: (date: string) => void;
}) {
  return (
    <section className="kp-assist" aria-labelledby="kp-me-days">
      <h3 className="kp-section-title" id="kp-me-days">Menú Ejecutivo por día</h3>
      <p className="kp-small kp-muted">
        Entrada y queque salen del menú publicado ese día. El fondo cambia entre plato del día y proteica:
        márcalo solo si la comanda lo respalda. Lo que no sepas queda sin dato.
      </p>
      <ul className="kp-assist-list">
        {rows.map((r) => (
          <DayItem key={r.date} row={r} onApplyFondo={onApplyFondo} onRetry={onRetry} />
        ))}
      </ul>
    </section>
  );
}

function DayItem({ row, onApplyFondo, onRetry }: { row: DayRow; onApplyFondo: (date: string, option: string) => void; onRetry: (date: string) => void }) {
  const [option, setOption] = useState("");
  const menu = typeof row.menu === "object" ? row.menu : null;
  const options = menu ? fondoOptions(menu, row.date) : [];
  // A day counts as having an Ejecutivo when it is published, or has saved
  // recipe options for that exact date (carta recipes do not count).
  const published = menu ? menu.courses.length > 0 || menu.recipes.some((r) => r.executive_date === row.date) : false;
  const missing = row.missingFondo.length;
  return (
    <li className="kp-assist-row">
      <div className="kp-assist-head">
        <strong>{dateLabel(row.date)}</strong>
        <span className="kp-small kp-muted">
          {plural(row.sales, "venta", "ventas")}
          {row.autoFilled ? ` · entrada y queque en ${es.format(row.autoFilled)}` : ""}
        </span>
      </div>
      {row.menu === "loading" ? (
        <p className="kp-small kp-muted">Leyendo el menú del día…</p>
      ) : row.menu === "error" ? (
        <p className="kp-small kp-attention-text">
          No pudimos leer el menú de ese día.{" "}
          <button type="button" className="stock-text-button" onClick={() => onRetry(row.date)}>Reintentar</button>
        </p>
      ) : !published ? (
        <p className="kp-small kp-attention-text">Sin Menú Ejecutivo publicado (feriado o sin edición). Revisa esas ventas fila por fila.</p>
      ) : missing === 0 ? (
        <p className="kp-small kp-ok-text">Fondo marcado en todas las ventas.</p>
      ) : (
        <div className="kp-assist-action">
          <Field label={`Fondo para ${plural(missing, "venta sin fondo", "ventas sin fondo")}`} htmlFor={`kp-fondo-${row.date}`}>
            <select id={`kp-fondo-${row.date}`} className="kitchen-input" value={option} onChange={(e) => setOption(e.target.value)}>
              <option value="">Elige el fondo…</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </Field>
          <button
            type="button"
            className="stock-button stock-button--outline"
            disabled={!option}
            onClick={() => {
              onApplyFondo(row.date, option);
              setOption("");
            }}
          >
            Aplicar a {es.format(missing)}
          </button>
        </div>
      )}
    </li>
  );
}

export function FeeBulk({ pending, onApply }: { pending: number; onApply: (ratePct: number) => void }) {
  const [rate, setRate] = useState("");
  const [tried, setTried] = useState(false);
  const value = parseFeeRate(rate);
  const error = tried && value === null ? "Escribe el porcentaje, por ejemplo 2,95." : undefined;
  return (
    <section className="kp-assist" aria-labelledby="kp-fee-bulk">
      <h3 className="kp-section-title" id="kp-fee-bulk">Comisión de SumUp</h3>
      {pending === 0 ? (
        <p className="kp-small kp-ok-text">Todas las ventas asignadas tienen comisión.</p>
      ) : (
        <div className="kp-assist-action">
          <Field
            label="Tasa por venta (%)"
            htmlFor="kp-fee-rate"
            error={error}
            hint={`Se calcula sobre el bruto de ${plural(pending, "venta sin comisión", "ventas sin comisión")}. Reembolsos y filas ya marcadas no cambian.`}
          >
            <input id="kp-fee-rate" className="kitchen-input kp-num" inputMode="decimal" placeholder="2,95" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
          <button
            type="button"
            className="stock-button stock-button--outline"
            onClick={() => {
              setTried(true);
              if (value === null) return;
              onApply(value);
              setRate("");
              setTried(false);
            }}
          >
            Aplicar a {es.format(pending)}
          </button>
        </div>
      )}
    </section>
  );
}
