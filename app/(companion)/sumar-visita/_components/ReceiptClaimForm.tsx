"use client";

import type { FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Input } from "../../../../src/ui/Input";
import type { ReceiptErrorKey } from "../../../../src/companion/receipt-claim-errors";

export type ReceiptClaimFormLabels = {
  codeLabel: string;
  exampleTitle?: string;
  exampleRow?: string;
  verificationNote: string;
  submit: string;
  verifying: string;
  errors: Record<ReceiptErrorKey | "error_empty", string>;
};

export function useReceiptClaimLabels(): ReceiptClaimFormLabels {
  const t = useTranslations("receiptClaim");
  return {
    codeLabel: t("code_label"),
    exampleTitle: t("example_title"),
    exampleRow: t("example_row"),
    verificationNote: t("verification_note"),
    submit: t("submit"),
    verifying: t("verifying"),
    errors: {
      error_empty: t("error_empty"),
      error_refund: t("error_refund"),
      error_duplicate: t("error_duplicate"),
      error_too_old: t("error_too_old"),
      error_future: t("error_future"),
      error_not_successful: t("error_not_successful"),
      error_currency: t("error_currency"),
      error_policy: t("error_policy"),
      error_invalid: t("error_invalid"),
      error_session: t("error_session"),
      error_not_found: t("error_not_found"),
      error_verifier: t("error_verifier"),
      error_unavailable: t("error_unavailable"),
      error_generic: t("error_generic")
    }
  };
}

export function ReceiptClaimForm({
  code,
  errorKey,
  pending,
  labels,
  onCodeChange,
  onSubmit
}: {
  code: string;
  errorKey: ReceiptErrorKey | "error_empty" | null;
  pending: boolean;
  labels: ReceiptClaimFormLabels;
  onCodeChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="c-form" aria-busy={pending}>
      {labels.exampleTitle && labels.exampleRow ? (
        <Receipt title={labels.exampleTitle} row={labels.exampleRow} code="TEYW7E8GR4" />
      ) : null}
      <Input
        type="text"
        name="transaction_code"
        label={labels.codeLabel}
        value={code}
        onChange={(event) => onCodeChange(event.target.value)}
        placeholder="TEYW7E8GR4"
        mono
        error={Boolean(errorKey)}
        readOnly={pending}
        autoCapitalize="characters"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        data-target="receipt-code"
      />
      {errorKey ? <p role="alert" className="c-error">{labels.errors[errorKey]}</p> : null}
      <button type="submit" className="c-btn" disabled={pending} data-target="receipt-submit">
        {pending ? labels.verifying : labels.submit}
      </button>
      {labels.verificationNote ? <p className="c-soft c-small">{labels.verificationNote}</p> : null}
    </form>
  );
}

/** Shown, not described: which line of the printed receipt to copy. */
export function Receipt({ title, row, code }: { title: string; row: string; code: string }) {
  return (
    <div className="c-slip-wrap" aria-hidden="true">
      <div className="c-slip">
        <span className="c-kicker">{title}</span>
        <span className="c-slip__bar"><i /><i /></span>
        <span className="c-slip__bar"><i /><i /></span>
        <span className="c-num c-slip__hit"><span>{row}</span><span>{code}</span></span>
        <span className="c-slip__bar"><i /><i /></span>
      </div>
    </div>
  );
}
