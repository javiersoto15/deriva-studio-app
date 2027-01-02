import { Loads } from "./MembersApp";
import { number, useAdmin, type Analytics } from "./data";

export function SummaryView({ onOpen }: { onOpen: (view: "claims" | "refunds") => void }) {
  const analytics = useAdmin<Analytics>("/admin/analytics");
  return (
    <Loads from={analytics}>
      {(data) => (
        <>
          {data.refund_flags.review_required > 0 && (
            <div className="stock-callout">
              <strong>
                {data.refund_flags.review_required === 1
                  ? "1 devolución por revisar"
                  : `${number(data.refund_flags.review_required)} devoluciones por revisar`}
              </strong>
              <span>{number(data.refund_flags.flagged_points)} puntos ya usados no se pudieron revertir por completo.</span>
              <button type="button" className="stock-text-button" onClick={() => onOpen("refunds")}>Ver devoluciones</button>
            </div>
          )}
          <div className="mb-groups">
            <Group title="Miembros" rows={[["Cuentas", data.members]]} />
            <Group
              title="Boletas"
              rows={[["Por revisar", data.claims.pending], ["Aprobadas", data.claims.approved], ["Rechazadas", data.claims.rejected]]}
              action={<button type="button" className="stock-text-button" onClick={() => onOpen("claims")}>Ver boletas</button>}
            />
            <Group title="Puntos" rows={[["Sumados", data.points.earned], ["Canjeados", data.points.redeemed], ["Revertidos", data.points.reversed]]} />
            <Group title="Canjes" rows={[["Con puntos", data.redemptions.paid], ["Sin costo en puntos", data.redemptions.zero_cost], ["Total", data.redemptions.total]]} />
          </div>
          <button type="button" className="stock-button stock-button--outline" disabled={analytics.loading} onClick={analytics.reload}>
            {analytics.loading ? "Actualizando…" : "Actualizar"}
          </button>
        </>
      )}
    </Loads>
  );
}

function Group({ title, rows, action }: { title: string; rows: [string, number][]; action?: React.ReactNode }) {
  return (
    <section className="mb-group">
      <h2>{title}</h2>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd className="stock-mono">{number(value)}</dd></div>
        ))}
      </dl>
      {action}
    </section>
  );
}
