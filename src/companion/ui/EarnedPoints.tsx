import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Count } from "./Count";
import { ConfirmedGlyph } from "./Glyphs";
import { Paper, Room } from "./Planes";

export type EarnedView = { points: number; receipt: string; amount: number | null; balance: number | null };

/** What was confirmed and how much it added. `heading` makes the number the screen title. */
export function EarnedSummary({ points, heading }: { points: number; heading?: boolean }) {
  const t = useTranslations("points");
  const receiptCopy = useTranslations("receiptClaim");
  const Title = heading ? "h1" : "p";
  return (
    <>
      <p className="c-confirmed"><ConfirmedGlyph /><span className="c-kicker">{receiptCopy("verified_eyebrow")}</span></p>
      <Title className="c-earned" {...(heading ? { tabIndex: -1, "data-focus-target": true } : {})}>
        <b className="c-balance">+<Count value={points} from={0} /></b>
        <span className="c-h2">{t("unit", { count: points })}</span>
      </Title>
      <p className="c-soft">{receiptCopy("verified_title")}</p>
    </>
  );
}

/** The receipt that earned them and, once the server says so, the balance after it. */
export function EarnedReceipt({ receipt, amount, balance }: Omit<EarnedView, "points">) {
  const t = useTranslations("points");
  const receiptCopy = useTranslations("receiptClaim");
  return (
    <dl className="c-facts c-rise">
      <div>
        <dt>{receiptCopy("receipt", { code: receipt })}</dt>
        {amount !== null && <dd className="c-num">${amount.toLocaleString("es-CL")}</dd>}
      </div>
      {balance !== null && (
        <div>
          <dt>{receiptCopy("now_have")}</dt>
          <dd className="c-num">{balance.toLocaleString("es-CL")} {t("unit", { count: balance })}</dd>
        </div>
      )}
    </dl>
  );
}

/** The confirmed result of a receipt: the Room itself turns green and hugs what it says. */
export function EarnedPoints({ points, receipt, amount, balance, nav, children }: EarnedView & { nav?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <Room tone="confirmed" nav={nav}>
        <EarnedSummary points={points} heading />
      </Room>
      <Paper>
        <EarnedReceipt receipt={receipt} amount={amount} balance={balance} />
        {children}
      </Paper>
    </>
  );
}
