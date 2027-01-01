import { useState, type ReactNode } from "react";
import { Loads } from "./MembersApp";
import { money, number, useAdmin, when, type AdminClaim, type ClaimState, type DeletionRequest, type Loaded, type Page } from "./data";

const LIMIT = 50;
const STATES: Record<ClaimState, string> = { pending: "Por revisar", approved: "Aprobada", rejected: "Rechazada" };
const FILTERS: [ClaimState | "", string][] = [["", "Todas"], ["pending", "Por revisar"], ["approved", "Aprobadas"], ["rejected", "Rechazadas"]];

export function ClaimsView() {
  const [state, setState] = useState<ClaimState | "">("");
  const [offset, setOffset] = useState(0);
  const claims = useAdmin<Page<AdminClaim>>(`/admin/receipt-claims?limit=${LIMIT}&offset=${offset}${state ? `&state=${state}` : ""}`);
  return (
    <>
      <p className="mb-note">Boletas que los miembros ingresaron en la app. Esta lista es solo de lectura.</p>
      <div className="stock-segmented stock-segmented--filter mb-filter" role="group" aria-label="Estado de la boleta">
        {FILTERS.map(([value, label]) => (
          <button key={label} type="button" aria-pressed={state === value} onClick={() => { setState(value); setOffset(0); }}>{label}</button>
        ))}
      </div>
      <Loads from={claims}>
        {(page) => (
          <Rows page={page} from={claims} onOffset={setOffset} empty={state ? "No hay boletas en este estado." : "Todavía no hay boletas."} columns={["Compra", "Monto", "Estado", "Ingresada", "Revisada"]}>
            {page.items.map((claim) => (
              <li key={claim.id} className="mb-row mb-row--claim">
                <strong>{when(claim.purchase_at)}</strong>
                <span className="stock-mono mb-num">{money(claim.amount_clp)}</span>
                <span className={claim.state === "pending" ? "mb-tag" : undefined}>{STATES[claim.state]}</span>
                <span className="mb-soft"><i>Ingresada </i>{when(claim.created_at)}</span>
                <span className="mb-soft">{claim.reviewed_at ? <><i>Revisada </i>{when(claim.reviewed_at)}</> : <b aria-hidden="true">—</b>}</span>
              </li>
            ))}
          </Rows>
        )}
      </Loads>
    </>
  );
}

export function DeletionsView() {
  const [offset, setOffset] = useState(0);
  const requests = useAdmin<Page<DeletionRequest>>(`/admin/account-deletions?limit=${LIMIT}&offset=${offset}`);
  return (
    <>
      <p className="mb-note">
        Miembros que pidieron eliminar su cuenta. Revisa cada caso a mano: esta pantalla no elimina datos, y el miembro puede retirar su solicitud mientras está aquí.
      </p>
      <Loads from={requests}>
        {(page) => (
          <Rows page={page} from={requests} onOffset={setOffset} empty="No hay solicitudes pendientes." columns={["Miembro", "Pedida"]}>
            {page.items.map((request) => (
              <li key={request.id} className="mb-row mb-row--deletion">
                <strong className="stock-mono">{request.member_id}</strong>
                <span className="mb-soft"><i>Pedida </i>{when(request.requested_at)}</span>
              </li>
            ))}
          </Rows>
        )}
      </Loads>
    </>
  );
}

function Rows<T>({ page, from, onOffset, empty, columns, children }: {
  page: Page<T>;
  from: Loaded<Page<T>>;
  onOffset: (offset: number) => void;
  empty: string;
  columns: string[];
  children: ReactNode;
}) {
  const last = page.offset + page.items.length;
  if (page.items.length === 0 && page.offset === 0) return <p className="mb-empty">{empty}</p>;
  return (
    <>
      <div className={`mb-head mb-row ${columns.length > 2 ? "mb-row--claim" : "mb-row--deletion"}`} aria-hidden="true">
        {columns.map((column) => <span key={column}>{column}</span>)}
      </div>
      <ul className="mb-list">{children}</ul>
      <div className="mb-pages">
        <span className="stock-mono" role="status">{page.items.length ? `${number(page.offset + 1)}–${number(last)}` : "0"} de {number(page.total)}</span>
        {page.total > LIMIT && (
          <span>
            <button type="button" className="stock-button stock-button--outline" disabled={from.loading || page.offset === 0} onClick={() => onOffset(Math.max(0, page.offset - LIMIT))}>Anteriores</button>
            <button type="button" className="stock-button stock-button--outline" disabled={from.loading || last >= page.total} onClick={() => onOffset(page.offset + LIMIT)}>Siguientes</button>
          </span>
        )}
      </div>
    </>
  );
}
