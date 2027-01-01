"use client";

import { useState } from "react";
import { useAccountDeletion, useRequestAccountDeletion, useWithdrawAccountDeletion } from "../../../../src/api/account-deletion";
import { FormError } from "../../../../src/companion/ui/Onboarding";
import { Sheet } from "../../../../src/ui/Sheet";

const requestedOn = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long" });

const contact = <a href="mailto:hola@derivastudio.cl" className="c-inline-link">hola@derivastudio.cl</a>;

/**
 * Asks the team to delete the account. A person reviews each request, so
 * nothing here says the account is, or will soon be, deleted.
 */
export function AccountDeletion() {
  const query = useAccountDeletion();
  const request = useRequestAccountDeletion();
  const withdraw = useWithdrawAccountDeletion();
  const [open, setOpen] = useState(false);
  const pending = query.data?.request ?? null;

  const close = () => {
    setOpen(false);
    request.reset();
  };
  const send = () => request.mutate(undefined, { onSuccess: () => setOpen(false) });

  return (
    <>
      <li className="c-row">
        <div aria-live="polite">
          {pending ? (
            <>
              <strong>Pediste eliminar tu cuenta</strong>
              <span className="c-soft c-small">
                El {requestedOn.format(new Date(pending.requested_at))}. El equipo la está revisando.
              </span>
            </>
          ) : (
            <>
              <strong>Eliminar cuenta</strong>
              <span className="c-soft c-small">
                {query.isError ? <>No pudimos cargar esta opción. Escríbenos a {contact}.</> : "El equipo revisa cada solicitud."}
              </span>
            </>
          )}
        </div>
        {pending ? (
          <button type="button" className="c-link" aria-label="Retirar la solicitud de eliminación" disabled={withdraw.isPending} onClick={() => withdraw.mutate(pending.id)}>
            {withdraw.isPending ? "Retirando…" : "Retirar"}
          </button>
        ) : query.isError ? (
          <button type="button" className="c-link" disabled={query.isFetching} onClick={() => void query.refetch()}>Reintentar</button>
        ) : (
          <button type="button" className="c-link" aria-label="Solicitar la eliminación de tu cuenta" disabled={!query.data} onClick={() => setOpen(true)}>
            Solicitar
          </button>
        )}
      </li>
      {withdraw.isError && pending ? (
        <li style={{ paddingBottom: 12 }}><FormError>No pudimos retirar la solicitud. Inténtalo otra vez.</FormError></li>
      ) : null}

      <Sheet
        open={open}
        onClose={close}
        title="¿Solicitar la eliminación de tu cuenta?"
        footer={
          <>
            <button type="button" className="c-btn" disabled={request.isPending} onClick={send}>
              {request.isPending ? "Enviando…" : "Enviar solicitud"}
            </button>
            <button type="button" className="c-btn c-btn--outline" onClick={close}>Mantener mi cuenta</button>
          </>
        }
      >
        <ul className="c-list">
          <li className="c-row"><div>Una persona del equipo revisa tu solicitud. La eliminación no es inmediata.</div></li>
          <li className="c-row"><div>Mientras la revisamos, puedes retirarla desde Cuenta.</div></li>
        </ul>
        <p className="c-soft">Si tienes dudas, escríbenos a {contact}.</p>
        {request.isError ? <FormError>No pudimos enviar tu solicitud. Inténtalo otra vez.</FormError> : null}
      </Sheet>
    </>
  );
}
