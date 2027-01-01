import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Count } from "./Count";
import { ConfirmedGlyph } from "./Glyphs";
import { Paper, Room } from "./Planes";

export type EarnedView = { points: number; receipt: string; amount: number | null; balance: number | null };

/** The confirmed result of a receipt: the Room itself turns green. */
export function EarnedPoints({ points, receipt, amount, balance, nav, children }: EarnedView & { nav?: ReactNode; children?: ReactNode }) {
  const t = useTranslations("points");
  const receiptCopy = useTranslations("receiptClaim");
  return (
    <>
      <Room tone="confirmed" nav={nav}>
        <ConfirmedGlyph />
        <p className="c-kicker">{receiptCopy("verified_eyebrow")}</p>
        <h1 className="c-open" style={{ alignItems: "baseline" }} tabIndex={-1} data-focus-target>
          <b className="c-balance">+<Count value={points} from={0} /></b>
          <span className="c-h2">{t("unit", { count: points })}</span>
        </h1>
        <p className="c-soft">
          {receiptCopy("verified_title")}
          {balance !== null && ` ${receiptCopy("new_balance", { points: balance.toLocaleString("es-CL") })}`}
        </p>
      </Room>
      <Paper>
        <dl className="c-facts">
          <div>
            <dt>{receiptCopy("receipt", { code: receipt })}</dt>
            {amount !== null && <dd className="c-num">${amount.toLocaleString("es-CL")}</dd>}
          </div>
        </dl>
        {children}
      </Paper>
    </>
  );
}
