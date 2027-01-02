import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loads } from "./MembersApp";
import { LIMIT, Rows } from "./Queues";
import { Outcome, SideSheet } from "./SideSheet";
import { AdminError, adminFetch, money, number, useAdmin, when, type Page, type Reconciliation, type RefundCase } from "./data";
import { changedFacts, NOTE_MAX, outcomeUnknown, resolveFailure, resolveRequest, reviewReason } from "./queueLogic";

const STATUS: Record<Reconciliation["status"], string> = {
  review_required: "Por revisar",
  resolved: "Revisada",
  reconciled: "Conciliada",
  pending: "Sin comprobar"
};
const pathFor = (offset: number) => `/admin/refund-reconciliations?limit=${LIMIT}&offset=${offset}`;

export function RefundsView() {
  const [offset, setOffset] = useState(0);
  const refunds = useAdmin<Page<RefundCase>>(pathFor(offset));
  const [open, setOpen] = useState<RefundCase | null>(null);
  const [saved, setSaved] = useState("");
  return (
    <>
      <p className="mb-note">
        Devoluciones de SumUp que el sistema no pudo cuadrar solo. Revisar un caso deja constancia con tu nota: no suma, quita ni devuelve puntos.
      </p>
      <Outcome text={saved} />
      <Loads from={refunds}>
        {(page) => {
          const waiting = page.items.filter((item) => item.reconciliation.status === "review_required");
          const rest = page.items.filter((item) => item.reconciliation.status !== "review_required");
          return (
            <Rows page={page} from={refunds} onOffset={setOffset} empty="No hay boletas aprobadas con devolución que revisar.">
              <li className="mb-section">
                <h2>Por revisar <span className="stock-mono">{number(waiting.length)}</span></h2>
                {waiting.length === 0 && <p className="mb-soft">Nada por revisar en esta página.</p>}
              </li>
              {waiting.map((item) => (
                <Case key={item.claim.id} item={item} onResolve={() => { setSaved(""); setOpen(item); }} />
              ))}
              {rest.length > 0 && <li className="mb-section"><h2>Historial</h2></li>}
              {rest.map((item) => <Case key={item.claim.id} item={item} />)}
            </Rows>
          );
        }}
      </Loads>
      {open && (
        <ResolveSheet
          item={open}
          path={pathFor(offset)}
          onClose={() => setOpen(null)}
          onListChanged={refunds.reload}
          onResolved={(message) => { setOpen(null); setSaved(message); refunds.reload(); }}
        />
      )}
    </>
  );
}

function Case({ item, onResolve }: { item: RefundCase; onResolve?: () => void }) {
  const r = item.reconciliation;
  const waiting = r.status === "review_required";
  return (
    <li className="mb-case" data-inactive={!waiting || undefined}>
      <div className="mb-case__head">
        <div>
          {waiting ? <strong>{reviewReason(r.review_reason)}</strong> : <strong>{STATUS[r.status] ?? r.status}</strong>}
          {r.status === "resolved" && (
            <>
              {r.resolution_note && <p className="mb-quote">{r.resolution_note}</p>}
              <p className="mb-soft">
                {r.resolved_at ? `Revisada el ${when(r.resolved_at)}` : "Revisada"}
              </p>
            </>
          )}
          {r.status === "reconciled" && <p className="mb-soft">El sistema revirtió los puntos sin ayuda.</p>}
        </div>
        {onResolve && (
          <button type="button" className="stock-button stock-button--outline" aria-label={`Revisar la devolución de la boleta ${r.receipt}`} onClick={onResolve}>Revisar</button>
        )}
      </div>
      <Facts item={item} />
    </li>
  );
}

function Facts({ item }: { item: RefundCase }) {
  const r = item.reconciliation;
  return (
    <>
      <dl className="mb-facts">
        <div><dt>Puntos sin revertir</dt><dd className="stock-mono mb-num">{number(r.flagged_points)}</dd></div>
        <div><dt>Revertidos</dt><dd className="stock-mono">{number(r.reversed_points)} de {number(r.awarded_points)}</dd></div>
        <div><dt>Monto de la compra</dt><dd className="stock-mono">{money(item.claim.amount_clp)}</dd></div>
        <div><dt>Monto devuelto</dt><dd className="stock-mono">{r.last_refunded_clp === undefined ? "Sin dato" : money(r.last_refunded_clp)}</dd></div>
        <div><dt>Compra</dt><dd>{when(item.claim.purchase_at)}</dd></div>
        <div><dt>Comprobada</dt><dd>{r.checked_at ? when(r.checked_at) : "Nunca"}</dd></div>
      </dl>
      <p className="mb-ids">Boleta <span className="mb-id">{r.receipt}</span> · Miembro <span className="mb-id">{r.member_id}</span></p>
    </>
  );
}

type Notice = { kind: "changed" | "handled" | "unknown"; text: string };

function ResolveSheet({ item, path, onClose, onListChanged, onResolved }: {
  item: RefundCase;
  path: string;
  onClose: () => void;
  onListChanged: () => void;
  onResolved: (message: string) => void;
}) {
  // What the manager is reading. It only changes after a conflict, with a notice,
  // and the checked_at sent is always the one on screen.
  const [shown, setShown] = useState(item);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const alert = useRef<HTMLDivElement>(null);
  useEffect(() => alert.current?.focus(), [notice]);
  const r = shown.reconciliation;
  const locked = notice?.kind === "handled" || notice?.kind === "unknown";

  async function conflict() {
    onListChanged();
    try {
      const page = await adminFetch<Page<RefundCase>>(path);
      const next = page.items.find((candidate) => candidate.claim.id === shown.claim.id);
      if (!next) throw new AdminError(404);
      const changed = changedFacts(r, next.reconciliation);
      setShown(next);
      setNotice(
        next.reconciliation.status === "review_required"
          ? { kind: "changed", text: `Este caso cambió mientras lo revisabas${changed.length ? `: ${changed.join(", ")}` : ""}. No se guardó nada. Lee los datos de nuevo; tu nota sigue aquí. Si todavía vale, vuelve a guardarla.` }
          : { kind: "handled", text: "Otra persona ya cerró este caso. No se guardó nada tuyo. Tu nota sigue aquí por si quieres copiarla." }
      );
    } catch {
      setNotice({ kind: "unknown", text: "Este caso cambió y no pudimos cargar su versión nueva. No se guardó nada. Copia tu nota si la necesitas, cierra y vuelve a abrir el caso desde la lista." });
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || locked) return;
    const request = resolveRequest(r, note);
    if ("error" in request) return setError(request.error);
    setBusy(true);
    setError("");
    try {
      await adminFetch(`/admin/refund-reconciliations/${encodeURIComponent(shown.claim.id)}/resolve`, { method: "POST", body: request.body });
      onResolved(`Devolución de la boleta ${r.receipt} marcada como revisada. No se movieron puntos.`);
    } catch (problem) {
      const status = problem instanceof AdminError ? problem.status : 0;
      if (status === 409) await conflict();
      else {
        setError(resolveFailure(status));
        // A lost reply may have been applied: show the list as the server has it.
        if (outcomeUnknown(status)) onListChanged();
      }
      setBusy(false);
    }
  }

  const length = note.trim().length;
  return (
    <SideSheet
      title="Revisar devolución"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          {error && <p className="stock-inline-error" role="alert">{error}</p>}
          {!locked && <button className="stock-button" disabled={busy}>{busy ? "Guardando…" : "Marcar como revisada"}</button>}
        </>
      }
    >
      {notice && <div className="stock-callout" role="alert" tabIndex={-1} ref={alert}><strong>{notice.kind === "handled" ? "Ya está cerrado" : "El caso cambió"}</strong><span>{notice.text}</span></div>}
      <div className="mb-brief">
        <strong>{r.status === "review_required" ? reviewReason(r.review_reason) : STATUS[r.status] ?? r.status}</strong>
        <Facts item={shown} />
      </div>
      <div className="mb-field" data-error={error && !note.trim() ? true : undefined}>
        <label htmlFor="resolve-note">Qué revisaste y qué decidiste</label>
        <textarea id="resolve-note" rows={5} value={note} readOnly={locked} aria-describedby="resolve-note-hint" onChange={(event) => { setError(""); setNote(event.target.value); }} />
        <p id="resolve-note-hint" className="mb-count">
          <span>Queda en el historial del caso.</span>
          <span className="stock-mono" data-over={length > NOTE_MAX || undefined}>{number(length)}/{number(NOTE_MAX)}</span>
        </p>
      </div>
      <div className="mb-plain">
        <strong>Esto no cambia puntos.</strong>
        <span>Solo deja constancia de que una persona miró el caso. El saldo del miembro queda igual: los {number(r.flagged_points)} puntos siguen sin revertir.</span>
      </div>
    </SideSheet>
  );
}
