import { useEffect, useState, type FormEvent } from "react";
import { Loads } from "./MembersApp";
import { LIMIT, Rows } from "./Queues";
import { Outcome, SideSheet } from "./SideSheet";
import { AdminError, adminFetch, useAdmin, when, type DeletionRequest, type Page } from "./data";
import { beginRequest, completeRequest, deletionActions, deletionFailure, deletionStage, outcomeUnknown, recoverRequest } from "./queueLogic";

const statusOf = (problem: unknown) => (problem instanceof AdminError ? problem.status : 0);
type Step = "begin" | "complete" | "recover";
type Result = { request?: DeletionRequest } | undefined;

export function DeletionsView() {
  const [offset, setOffset] = useState(0);
  const requests = useAdmin<Page<DeletionRequest>>(`/admin/account-deletions?limit=${LIMIT}&offset=${offset}`);
  const [busy, setBusy] = useState("");
  const [saved, setSaved] = useState("");
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);
  const [step, setStep] = useState<{ kind: Step; request: DeletionRequest } | null>(null);
  // What an action returned, used until the next list arrives: the assignment id
  // can change (recover), and later steps must send the current one.
  const [returned, setReturned] = useState<Record<string, DeletionRequest>>({});
  useEffect(() => setReturned({}), [requests.data]);
  const keep = (result: Result) => {
    const request = result?.request;
    if (request?.id) setReturned((all) => ({ ...all, [request.id]: request }));
  };

  async function act(action: "take" | "release", request: DeletionRequest) {
    setBusy(request.id);
    setSaved("");
    setFailed(null);
    try {
      keep(await adminFetch<Result>(`/admin/account-deletions/${encodeURIComponent(request.id)}/${action}`, {
        method: "POST",
        body: action === "release" ? { assignment_id: request.assignment_id } : undefined
      }));
      setSaved(action === "take" ? `Tomaste la solicitud de ${request.member_id}. Todavía no elimines nada: primero márcala en curso.` : `Soltaste la solicitud de ${request.member_id}. Otra persona puede tomarla.`);
    } catch (problem) {
      setFailed({ id: request.id, text: deletionFailure(action, statusOf(problem)) });
    }
    setBusy("");
    requests.reload();
  }

  return (
    <>
      <p className="mb-note">
        Miembros que pidieron eliminar su cuenta. Los datos se eliminan a mano, fuera de esta pantalla; aquí solo queda el registro de cada paso: tomar el caso, marcarlo en curso y, cuando los datos ya no existan, dejar constancia. El miembro puede retirar su solicitud hasta que la marques en curso.
      </p>
      <Outcome text={saved} />
      <Loads from={requests}>
        {(page) => (
          <Rows page={page} from={requests} onOffset={setOffset} empty="No hay solicitudes pendientes." row="mb-row--deletion" columns={["Miembro", "Pedida", "En qué está", ""]}>
            {page.items.map((listed) => {
              const request = { ...listed, ...returned[listed.id] };
              const stage = deletionStage(request);
              const actions = deletionActions(request);
              const waits = busy === request.id;
              const open = (kind: Step) => { setSaved(""); setFailed(null); setStep({ kind, request }); };
              const who = request.assigned_to_me === true ? "tú" : request.assigned_to_name?.trim() || (request.assigned_to_me === false ? "otra persona" : "");
              return (
                <li key={request.id} className="mb-row mb-row--deletion">
                  <strong className="mb-id">{request.member_id}</strong>
                  <span className="mb-soft"><i>Pedida </i>{when(request.requested_at)}</span>
                  <span>
                    {stage === "open" && <span className="mb-soft">Nadie la ha tomado</span>}
                    {stage === "taken" && (
                      <>
                        {who === "tú" ? "La tomaste tú" : who ? `La tomó ${who}` : "Tomada"}{request.assigned_at && <span className="mb-soft"> · {when(request.assigned_at)}</span>}
                        <span className="mb-stage mb-soft">Sin empezar: no elimines nada todavía.</span>
                      </>
                    )}
                    {stage === "processing" && (
                      <>
                        <span className="mb-tag">En curso</span> desde {when(request.processing_at!)}
                        <span className="mb-stage mb-soft">{who === "tú" ? "La llevas tú. " : who ? `La lleva ${who}. ` : ""}Ya no se puede soltar ni retirar.</span>
                      </>
                    )}
                    {stage !== "open" && request.assigned_to_me === false && <span className="mb-stage mb-soft">Solo quien la tomó puede seguir.</span>}
                  </span>
                  <span className="mb-acts">
                    {actions.includes("take") && (
                      <button type="button" className="stock-button stock-button--outline" disabled={waits} aria-label={`Tomar la solicitud de ${request.member_id}`} onClick={() => void act("take", request)}>{waits ? "Tomando…" : "Tomar"}</button>
                    )}
                    {actions.includes("begin") && (
                      <button type="button" className="stock-button stock-button--outline" disabled={waits} aria-label={`Marcar en curso la baja de ${request.member_id}`} onClick={() => open("begin")}>Marcar en curso</button>
                    )}
                    {actions.includes("complete") && (
                      <button type="button" className="stock-button stock-button--outline" disabled={waits} aria-label={`Dejar constancia de la baja de ${request.member_id}`} onClick={() => open("complete")}>Dejar constancia</button>
                    )}
                    {actions.includes("release") && (
                      <button type="button" className="stock-text-button" disabled={waits} aria-label={`Soltar la solicitud de ${request.member_id}`} onClick={() => void act("release", request)}>Soltar</button>
                    )}
                    {actions.includes("recover") && (
                      <button type="button" className="stock-text-button" disabled={waits} aria-label={`Recuperar el caso de ${request.member_id}`} onClick={() => open("recover")}>Recuperar caso</button>
                    )}
                  </span>
                  {failed?.id === request.id && <p className="mb-rowmsg" role="alert">{failed.text}</p>}
                </li>
              );
            })}
          </Rows>
        )}
      </Loads>
      {failed && !requests.data?.items.some((request) => request.id === failed.id) && <p className="mb-rowmsg" role="alert">{failed.text}</p>}
      {step && (
        <StepSheet
          key={step.kind + step.request.id}
          kind={step.kind}
          request={step.request}
          onClose={() => setStep(null)}
          onListChanged={requests.reload}
          onDone={(message, result) => { keep(result); setStep(null); setSaved(message); requests.reload(); }}
        />
      )}
    </>
  );
}

const STEPS = {
  begin: {
    title: "Marcar baja en curso",
    lead: "Este paso no elimina nada.",
    body: "Es el aviso de que vas a empezar a eliminar los datos de este miembro por fuera. Confirma aquí primero y elimina después: hasta que quede en curso, no elimines nada.",
    check: "Entiendo que desde ahora el miembro no podrá retirar su solicitud y que yo no podré soltar el caso.",
    after: "No se puede deshacer desde aquí. Si todavía no vas a eliminar los datos, cierra: el miembro conserva su derecho a retirar la solicitud.",
    action: "Marcar en curso",
    busy: "Marcando…"
  },
  complete: {
    title: "Dejar constancia de la baja",
    lead: "Este paso tampoco elimina nada.",
    body: "Solo deja constancia de que una persona ya eliminó los datos de este miembro por fuera. Si todavía no se eliminaron, cierra y vuelve cuando esté hecho.",
    check: "Confirmo que los datos de este miembro ya fueron eliminados por una persona, fuera de esta pantalla.",
    after: "La constancia no se puede deshacer desde aquí, y la solicitud sale de la lista.",
    action: "Dejar constancia",
    busy: "Registrando…"
  },
  recover: {
    title: "Recuperar el caso",
    lead: "Solo para cuando quien tomó el caso perdió el acceso.",
    body: "El caso pasa a tu nombre y esa persona ya no podrá continuarlo. Habla con ella antes. Recuperarlo no elimina nada ni cambia en qué está la baja.",
    check: "Confirmo que coordiné con la persona que tenía el caso y que sé lo que alcanzó a hacer.",
    after: "No se puede devolver el caso a esa persona desde aquí.",
    action: "Recuperar caso",
    busy: "Recuperando…"
  }
} as const;

/** The commitments, each with its own unticked box. None of them deletes anything. */
function StepSheet({ kind, request, onClose, onListChanged, onDone }: {
  kind: Step;
  request: DeletionRequest;
  onClose: () => void;
  onListChanged: () => void;
  onDone: (message: string, result: Result) => void;
}) {
  const copy = STEPS[kind];
  const [ticked, setTicked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Once the request on screen may no longer match the server, stop offering the step.
  const [stopped, setStopped] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || stopped) return;
    const ready = kind === "begin" ? beginRequest(request, ticked) : kind === "complete" ? completeRequest(request, ticked) : recoverRequest(request, ticked);
    if ("error" in ready) return setError(ready.error);
    setBusy(true);
    setError("");
    try {
      const result = await adminFetch<Result>(`/admin/account-deletions/${encodeURIComponent(request.id)}/${kind}`, { method: "POST", body: ready.body });
      onDone(
        kind === "begin"
          ? `La baja de ${request.member_id} quedó en curso. Ahora elimina los datos por fuera y vuelve a dejar constancia.`
          : kind === "complete"
            ? `Constancia registrada: los datos de ${request.member_id} fueron eliminados por fuera. Esta pantalla no eliminó nada.`
            : `El caso de ${request.member_id} quedó a tu nombre.${request.processing_at ? " La baja ya estaba en curso: revisa qué se eliminó antes de continuar." : ""}`,
        result
      );
    } catch (problem) {
      const status = statusOf(problem);
      setError(deletionFailure(kind, status));
      onListChanged();
      // Begin can be repeated safely for the same assignment; the others cannot be judged from here.
      if (status === 404 || status === 409 || (outcomeUnknown(status) && kind !== "begin")) setStopped(true);
      setBusy(false);
    }
  }

  return (
    <SideSheet
      title={copy.title}
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          {error && <p className="stock-inline-error" role="alert">{error}</p>}
          {!stopped && <button className="stock-button" disabled={busy}>{busy ? copy.busy : copy.action}</button>}
        </>
      }
    >
      <div className="mb-plain">
        <strong>{copy.lead}</strong>
        <span>{copy.body}</span>
      </div>
      {kind === "recover" && request.processing_at && (
        <div className="stock-callout">
          <strong>Esta baja ya está en curso</strong>
          <span>Desde el {when(request.processing_at)}. Puede que algunos datos ya estén eliminados. Averigua qué se hizo antes de continuar.</span>
        </div>
      )}
      <dl className="mb-facts mb-facts--pair">
        <div><dt>Miembro</dt><dd className="mb-id">{request.member_id}</dd></div>
        <div><dt>Pedida</dt><dd>{when(request.requested_at)}</dd></div>
        {request.processing_at && kind !== "recover" && <div><dt>En curso desde</dt><dd>{when(request.processing_at)}</dd></div>}
      </dl>
      <label className="stock-check mb-attest" data-error={error && !ticked && !stopped ? true : undefined}>
        <input type="checkbox" checked={ticked} disabled={busy || stopped} onChange={(event) => { setError(""); setTicked(event.target.checked); }} />
        <span>{copy.check}</span>
      </label>
      <p className="mb-soft">{copy.after}</p>
    </SideSheet>
  );
}
