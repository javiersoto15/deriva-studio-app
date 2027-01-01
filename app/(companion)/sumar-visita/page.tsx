"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { usePointsBalance, useSubmitReceiptClaim, type ReceiptClaimResponse } from "../../../src/api/hooks";
import { receiptClaimErrorKey } from "../../../src/companion/receipt-claim-errors";
import { EarnedPoints } from "../../../src/companion/ui/EarnedPoints";
import { BackGlyph } from "../../../src/companion/ui/Glyphs";
import { ReceiptClaimForm } from "./_components/ReceiptClaimForm";

export default function SumarVisitaPage() {
  const t = useTranslations("receiptClaim");
  const submit = useSubmitReceiptClaim();
  const [code, setCode] = useState("");
  const [errorKey, setErrorKey] = useState<ReturnType<typeof receiptClaimErrorKey> | "error_empty" | null>(null);
  const [result, setResult] = useState<{ claim: ReceiptClaimResponse; at: number } | null>(null);
  const balance = usePointsBalance();
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.querySelector<HTMLElement>("[data-focus-target]")?.focus({ preventScroll: true });
  }, [result]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorKey(null);
    setResult(null);
    const transactionCode = code.trim();
    if (!transactionCode) {
      setErrorKey("error_empty");
      return;
    }
    try {
      const verified = await submit.mutateAsync({ transaction_code: transactionCode });
      setResult({ claim: verified, at: Date.now() });
    } catch (error) {
      const status = error && typeof error === "object" && typeof (error as { status?: unknown }).status === "number"
        ? (error as { status: number }).status
        : null;
      const body = error && typeof error === "object" ? (error as { body?: unknown }).body : null;
      setErrorKey(receiptClaimErrorKey(status, body));
    }
  }

  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
      <Link href="/cartera" className="c-back"><BackGlyph />{t("wallet")}</Link>

      {result ? (
        <>
          <div ref={resultRef} role="status">
            <EarnedPoints
              points={result.claim.ledger_entry.points}
              receipt={result.claim.ledger_entry.receipt ?? code.trim()}
              amount={result.claim.claim.amount_clp ?? null}
              // Only the balance the server returned after this claim.
              balance={balance.data && balance.dataUpdatedAt >= result.at ? balance.data.available_points : null}
            />
          </div>
          <div className="c-actions">
            <Link href="/cartera" className="c-btn">{t("view_points")}</Link>
            <button type="button" className="c-btn c-btn--outline" onClick={() => { setResult(null); setCode(""); }}>
              {t("another_code")}
            </button>
          </div>
        </>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "8px 0 18px" }}>
            <h1 className="c-h1">{t("title")}</h1>
            <p className="c-soft">{t("intro")}</p>
          </div>

          <ReceiptClaimForm
            code={code}
            errorKey={errorKey}
            pending={submit.isPending}
            onCodeChange={(value) => { setErrorKey(null); setCode(value); }}
            onSubmit={onSubmit}
            labels={{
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
            }}
          />
        </>
      )}
      </main>
    </div>
  );
}
