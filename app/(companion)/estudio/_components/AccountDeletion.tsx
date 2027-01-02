"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAccountDeletion, useRequestAccountDeletion, useWithdrawAccountDeletion } from "../../../../src/api/account-deletion";
import { FormError } from "../../../../src/companion/ui/Onboarding";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";
import { Sheet } from "../../../../src/ui/Sheet";

const mail = () => <a href="mailto:hola@derivastudio.cl" className="c-inline-link">hola@derivastudio.cl</a>;

/**
 * Asks the team to delete the account. A person reviews each request, so
 * nothing here says the account is, or will soon be, deleted.
 */
export function AccountDeletion() {
  const t = useTranslations("deletion");
  const common = useTranslations("common");
  const locale = useActiveBackendLocale();
  const query = useAccountDeletion();
  const request = useRequestAccountDeletion();
  const withdraw = useWithdrawAccountDeletion();
  const [open, setOpen] = useState(false);
  const pending = query.data?.request ?? null;
  // Once the team starts removing data there is nothing left to withdraw.
  const started = Boolean(pending?.processing_at);
  const late = withdraw.error instanceof Error && /failed: 409/.test(withdraw.error.message);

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
              <strong>{t(started ? "processing" : "requested")}</strong>
              <span className="c-soft c-small">
                {started ? t.rich("processing_body", { mail }) : t("requested_body", {
                  date: new Intl.DateTimeFormat(locale, { timeZone: "America/Santiago", day: "numeric", month: "long" }).format(new Date(pending.requested_at))
                })}
              </span>
            </>
          ) : (
            <>
              <strong>{t("row")}</strong>
              <span className="c-soft c-small">
                {query.isError ? t.rich("load_failed", { mail }) : t("row_body")}
              </span>
            </>
          )}
        </div>
        {started ? null : pending ? (
          <button type="button" className="c-link" aria-label={t("withdraw_named")} disabled={withdraw.isPending} onClick={() => withdraw.mutate(pending.id)}>
            {t(withdraw.isPending ? "withdrawing" : "withdraw")}
          </button>
        ) : query.isError ? (
          <button type="button" className="c-link" disabled={query.isFetching} onClick={() => void query.refetch()}>{t("retry")}</button>
        ) : (
          <button type="button" className="c-link" aria-label={t("request_named")} disabled={!query.data} onClick={() => setOpen(true)}>
            {t("request")}
          </button>
        )}
      </li>
      {withdraw.isError && pending && !started ? (
        <li style={{ paddingBottom: 12 }}><FormError>{late ? t.rich("withdraw_late", { mail }) : t("withdraw_failed")}</FormError></li>
      ) : null}

      <Sheet
        open={open}
        onClose={close}
        title={t("title")}
        footer={
          <>
            <button type="button" className="c-btn" disabled={request.isPending} onClick={send}>
              {request.isPending ? common("sending") : t("send")}
            </button>
            <button type="button" className="c-btn c-btn--outline" onClick={close}>{t("keep")}</button>
          </>
        }
      >
        <ul className="c-list">
          <li className="c-row"><div>{t("note_review")}</div></li>
          <li className="c-row"><div>{t("note_withdraw")}</div></li>
        </ul>
        <p className="c-soft">{t.rich("questions", { mail })}</p>
        {request.isError ? <FormError>{t("send_failed")}</FormError> : null}
      </Sheet>
    </>
  );
}
