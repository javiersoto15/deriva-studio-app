"use client";

import type { FormEvent } from "react";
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
        // Shown, not described: which line of the printed receipt to copy.
        <div className="c-slip" aria-hidden="true">
          <strong>{labels.exampleTitle}</strong>
          <span className="c-num c-slip__hit"><span>{labels.exampleRow}</span><span>TEYW7E8GR4</span></span>
        </div>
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
      <p className="c-soft c-small">{labels.verificationNote}</p>
    </form>
  );
}
