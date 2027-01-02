"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useState } from "react";
import { useReceipts } from "../../../../src/api/receipts";
import { purchaseAmount, purchaseWhen } from "../../../../src/companion/feedback-copy";
import { formatPoints, signedPoints } from "../../../../src/companion/points";
import { hasRefund, mergeReceipts, receiptPoints, receiptSummary, type Receipt } from "../../../../src/companion/receipts";
import { ForwardGlyph } from "../../../../src/companion/ui/Glyphs";
import { LoadProblem } from "../../../../src/companion/ui/LoadProblem";
import { santiagoDay } from "../../../../src/lib/santiago";
import { Sheet } from "../../../../src/ui/Sheet";
import { ActivityFrame, ActivityLoading } from "./ActivityFrame";

export function Receipts() {
  const t = useTranslations("activity");
  const { data, isPaused, isError, isFetchingNextPage, isFetchNextPageError, hasNextPage, fetchNextPage, refetch } = useReceipts();
  const [openId, setOpenId] = useState<string | null>(null);
  const receipts = mergeReceipts(data?.pages ?? []);
  const open = receipts.find((receipt) => receipt.order_id === openId);

  return (
    <ActivityFrame view="receipts" photo={receipts.length === 0} review={receipts.length > 0}>
      {!data ? (
        isError || isPaused ? <LoadProblem paused={isPaused} onRetry={() => void refetch()} /> : <ActivityLoading label={t("receipts_loading")} />
      ) : receipts.length === 0 ? (
        <section className="c-card c-state">
          <h2 className="c-h2">{t("receipts_empty_title")}</h2>
          <p className="c-soft">{t("receipts_empty_body")}</p>
          <Link href="/sumar-visita" className="c-btn" style={{ marginTop: 10 }}>{t("add_visit")}</Link>
        </section>
      ) : (
        <>
          <ReceiptList receipts={receipts} onOpen={setOpenId} />
          {hasNextPage && (
            <div className="c-stack" style={{ paddingTop: 16 }}>
              {isFetchNextPageError && <p role="alert" className="c-well c-small">{t("receipts_more_failed")}</p>}
              <button type="button" className="c-btn c-btn--outline" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
                {t(isFetchingNextPage ? "receipts_more_loading" : "receipts_more")}
              </button>
            </div>
          )}
          <div className="c-stack" style={{ paddingTop: 32 }}>
            <p className="c-soft">{t("receipts_note")}</p>
            <Link href="/sumar-visita" className="c-btn">{t("add_visit")}</Link>
          </div>
        </>
      )}
      <Sheet
        open={Boolean(open)}
        onClose={() => setOpenId(null)}
        title={t("receipt_title")}
        // Closes on the way out: Next keeps this screen's state for the way back.
        footer={open?.feedback_eligible ? (
          <Link href={`/feedback?order=${encodeURIComponent(open.order_id)}`} prefetch={false} className="c-btn" onClick={() => setOpenId(null)}>{t("receipt_rate")}</Link>
        ) : undefined}
      >
        {open && <ReceiptDetail receipt={open} />}
      </Sheet>
    </ActivityFrame>
  );
}

const dateTag = (locale: string) => (locale === "es" ? "es-CL" : locale === "en" ? "en-GB" : locale);
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Newest first, under the month they were bought in. */
export function ReceiptList({ receipts, onOpen }: { receipts: readonly Receipt[]; onOpen: (orderId: string) => void }) {
  const t = useTranslations("activity");
  const locale = useLocale();
  const months = new Map<string, Receipt[]>();
  for (const receipt of receipts) {
    const month = santiagoDay(new Date(receipt.purchase_at)).slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), receipt]);
  }
  const monthLabel = new Intl.DateTimeFormat(dateTag(locale), { month: "long", year: "numeric", timeZone: "America/Santiago" });
  return [...months].map(([month, items]) => (
    <section key={month} className="c-section">
      <h2 className="c-kicker">{capitalize(monthLabel.format(new Date(items[0].purchase_at)))}</h2>
      <ul className="c-list">
        {items.map((receipt) => {
          const summary = receiptSummary(receipt);
          const { net } = receiptPoints(receipt);
          return (
            <li key={receipt.order_id}>
              <button type="button" className="c-receipt" aria-haspopup="dialog" onClick={() => onOpen(receipt.order_id)}>
                <span className="c-receipt__what">
                  <strong>{!summary ? t("receipt_plain") : summary.more > 0 ? t("receipt_products_more", summary) : summary.names}</strong>
                  <span className="c-receipt__facts c-soft c-small">
                    {[
                      purchaseWhen(receipt.purchase_at, locale),
                      t("receipt_points", { count: net, shown: formatPoints(net) }),
                      hasRefund(receipt) ? t("receipt_refunded") : null
                    ].filter(Boolean).map((fact, index) => <Fragment key={index}>{index > 0 && " · "}<span>{fact}</span></Fragment>)}
                  </span>
                </span>
                <span className="c-receipt__amount c-num">{purchaseAmount(receipt.gross_clp ?? receipt.amount_clp)}<ForwardGlyph /></span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

export function ReceiptDetail({ receipt }: { receipt: Receipt }) {
  const t = useTranslations("activity");
  const locale = useLocale();
  const points = receiptPoints(receipt);
  const when = new Intl.DateTimeFormat(dateTag(locale), {
    weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Santiago"
  }).format(new Date(receipt.purchase_at));
  const products = receipt.products ?? [];
  const tips = receipt.tips_clp ?? 0;
  const refunded = receipt.refunded_clp ?? 0;
  const gross = receipt.gross_clp ?? null;
  const minus = (clp: number) => `−${purchaseAmount(clp)}`;
  return (
    <>
      <p className="c-soft">{capitalize(when)}</p>
      <div className="c-slip-wrap">
        <div className="c-slip c-bill">
          {products.length > 0 ? (
            <ul>
              {products.map((product, index) => (
                <li key={index}>
                  <span>{product.quantity !== 1 && <b className="c-num">{product.quantity.toLocaleString(dateTag(locale))} × </b>}{product.name}</span>
                  <span className="c-num">{purchaseAmount(product.total_clp)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="c-soft c-small">{t("receipt_no_products")}</p>}
          <dl>
            {tips > 0 && <div><dt>{t("receipt_tip")}</dt><dd className="c-num">{purchaseAmount(tips)}</dd></div>}
            {gross !== null && <div className="c-bill__total"><dt>{t("receipt_total")}</dt><dd className="c-num">{purchaseAmount(gross)}</dd></div>}
            {refunded > 0 && <div><dt>{t("receipt_refund")}</dt><dd className="c-num">{minus(refunded)}</dd></div>}
            {gross !== receipt.amount_clp && <div><dt>{t("receipt_eligible")}</dt><dd className="c-num">{purchaseAmount(receipt.amount_clp)}</dd></div>}
          </dl>
          <p className="c-bill__code"><span className="c-soft c-small">{t("receipt_code")}</span><span className="c-num">{receipt.receipt_code}</span></p>
        </div>
      </div>
      <dl className="c-facts c-bill-points">
        {(points.bonus > 0 || points.reversed > 0) && <div><dt className="c-soft">{t("receipt_points_base")}</dt><dd className="c-num">{signedPoints(points.base)}</dd></div>}
        {points.bonus > 0 && <div><dt className="c-soft">{t("receipt_points_bonus")}</dt><dd className="c-num">{signedPoints(points.bonus)}</dd></div>}
        {points.reversed > 0 && <div><dt className="c-soft">{t("receipt_points_reversed")}</dt><dd className="c-num">{signedPoints(-points.reversed)}</dd></div>}
        <div><dt><strong>{t("receipt_points_net")}</strong></dt><dd className="c-num"><strong>{formatPoints(points.net)}</strong></dd></div>
      </dl>
    </>
  );
}
