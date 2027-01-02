import { useState } from "react";
import { Loads } from "./MembersApp";
import { LIMIT, Rows } from "./Queues";
import { money, useAdmin, when, type OrderFeedback, type Page } from "./data";

/** What members said about a purchase. Private to the team, never published. */
export function FeedbackView() {
  const [offset, setOffset] = useState(0);
  const feedback = useAdmin<Page<OrderFeedback>>(`/admin/order-feedback?limit=${LIMIT}&offset=${offset}`);
  return (
    <>
      <p className="mb-note">Lo que los miembros dijeron de una compra, con nota de 1 a 5. Es privado para el equipo: no se publica. Esta lista es solo de lectura.</p>
      <Loads from={feedback}>
        {(page) => (
          <Rows page={page} from={feedback} onOffset={setOffset} empty="Todavía no hay opiniones de compras." row="mb-row--opinion" columns={["Nota", "Comentario", "Compra", "Monto", "Recibida"]}>
            {page.items.map((item) => (
              <li key={item.order_id} className="mb-row mb-row--opinion">
                <span><span className={`stock-mono mb-num${item.rating <= 2 ? " mb-tag" : ""}`} aria-label={`Nota ${item.rating} de 5`}>{item.rating}/5</span></span>
                <span>
                  {item.comment?.trim() ? <span className="mb-comment">{item.comment}</span> : <span className="mb-soft">Sin comentario</span>}
                  <span className="mb-ids">Pedido <span className="mb-id">{item.order_id}</span> · Miembro <span className="mb-id">{item.member_id}</span></span>
                </span>
                <span className="mb-soft"><i>Compra </i>{when(item.purchase_at)}</span>
                <span className="stock-mono">{money(item.amount_clp)}</span>
                <span className="mb-soft"><i>Recibida </i>{when(item.created_at)}</span>
              </li>
            ))}
          </Rows>
        )}
      </Loads>
    </>
  );
}
