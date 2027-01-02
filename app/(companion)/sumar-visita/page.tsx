"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";

import { usePointsBalance, useSubmitReceiptClaim, type ReceiptClaimResponse } from "../../../src/api/hooks";
import { receiptClaimErrorKey } from "../../../src/companion/receipt-claim-errors";
import { EarnedPoints } from "../../../src/companion/ui/EarnedPoints";
import { BackGlyph } from "../../../src/companion/ui/Glyphs";
import { Paper, Room } from "../../../src/companion/ui/Planes";
import { ReceiptClaimForm, useReceiptClaimLabels } from "./_components/ReceiptClaimForm";

export default function SumarVisitaPage() {
  const t = useTranslations("receiptClaim");
  const labels = useReceiptClaimLabels();
  const submit = useSubmitReceiptClaim();
  const [code, setCode] = useState("");
  const [errorKey, setErrorKey] = useState<ReturnType<typeof receiptClaimErrorKey> | "error_empty" | null>(null);
  const [result, setResult] = useState<{ claim: ReceiptClaimResponse; at: number } | null>(null);
  const balance = usePointsBalance();
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!result) return;
    // The form may have been scrolled to its field; the result starts at its top.
    window.scrollTo(0, 0);
    resultRef.current?.querySelector<HTMLElement>("[data-focus-target]")?.focus({ preventScroll: true });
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

  const back = <Link href="/cartera" className="c-back"><BackGlyph />{t("wallet")}</Link>;

  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        {result ? (
          <div ref={resultRef} role="status" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
            <EarnedPoints
              nav={back}
              points={result.claim.ledger_entry.points}
              receipt={result.claim.ledger_entry.receipt ?? code.trim()}
              amount={result.claim.claim.amount_clp ?? null}
              // Only the balance the server returned after this claim.
              balance={balance.data && balance.dataUpdatedAt >= result.at ? balance.data.available_points : null}
            >
              <div className="c-actions">
                <Link href="/cartera" className="c-btn">{t("view_points")}</Link>
                <button type="button" className="c-btn c-btn--outline" onClick={() => { setResult(null); setCode(""); }}>
                  {t("another_code")}
                </button>
              </div>
            </EarnedPoints>
          </div>
        ) : (
          <>
            <Room nav={back}><h1 className="c-h1">{t("title")}</h1></Room>
            <Paper>
              <p className="c-soft" style={{ paddingBottom: 20 }}>{t("intro")}</p>
              <ReceiptClaimForm
                code={code}
                errorKey={errorKey}
                pending={submit.isPending}
                onCodeChange={(value) => { setErrorKey(null); setCode(value); }}
                onSubmit={onSubmit}
                labels={labels}
              />
            </Paper>
          </>
        )}
      </main>
    </div>
  );
}
