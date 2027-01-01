import { useTranslations } from "next-intl";
import { Count } from "./Count";
import { ConfirmedGlyph } from "./Glyphs";

export type EarnedView = { points: number; receipt: string; amount: number | null; balance: number | null; /** Show the figure at once instead of counting to it. */ settled?: boolean };

/** The confirmed result of a receipt. Also drawn inside the walkthroughs. */
export function EarnedPoints({ points, receipt, amount, balance, settled }: EarnedView) {
  const t = useTranslations("points");
  const receiptCopy = useTranslations("receiptClaim");
  return (
    <div className="c-state c-state--top">
      <p className="c-confirmed"><ConfirmedGlyph />{receiptCopy("verified_eyebrow")}</p>
      <h1 className="c-points c-points--earned" tabIndex={-1} data-focus-target>
        <b>+<Count value={points} from={settled ? points : 0} /></b>
        <span>{t("unit", { count: points })}</span>
      </h1>
      <p className="c-soft" style={{ fontSize: 17, lineHeight: "25px" }}>
        {receiptCopy("verified_title")}
        {balance !== null && ` ${receiptCopy("new_balance", { points: balance.toLocaleString("es-CL") })}`}
      </p>
      <dl className="c-facts" style={{ marginTop: 4 }}>
        <div>
          <dt>{receiptCopy("receipt", { code: receipt })}</dt>
          {amount !== null && <dd className="c-num">${amount.toLocaleString("es-CL")}</dd>}
        </div>
      </dl>
    </div>
  );
}
