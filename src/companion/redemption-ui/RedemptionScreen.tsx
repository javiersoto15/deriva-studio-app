import Link from "next/link";
import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef } from "react";
import type { RedemptionState } from "../redemption-state";
import { formatPoints } from "../points";
import type { Eligibility } from "../reward-eligibility";
import { BackGlyph, CloseGlyph, ConfirmedGlyph } from "../ui/Glyphs";
import { Paper, Room } from "../ui/Planes";
import { Ticket } from "../ui/Ticket";

export const REDEMPTION_SECONDS = 60;

export type RedemptionScreenProps = {
  state: RedemptionState;
  reward: { name: string; detail: string; quantity: number; cost: number } | null;
  /** What the reward covers. "loading" while the menu names arrive, null when it sets no limit. */
  eligibility?: Eligibility | "loading" | null;
  /** Spendable points before redeeming, null while unknown. */
  balance: number | null;
  /** Points left, only when read from the server after the redemption. */
  balanceAfter: number | null;
  onStart: () => void;
  onRetry: () => void;
};

/** Presentation only: every state of /canjear, from before the code to after. */
export function RedemptionScreen({ state, reward, eligibility = null, balance, balanceAfter, onStart, onRetry }: RedemptionScreenProps) {
  const t = useTranslations("redemption");
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  // The screen swaps without navigation, so move focus to the new heading.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus({ preventScroll: true });
  }, [state.kind]);

  if (state.kind === "redeemed") {
    return (
      <div className="c-ground">
        <main className="c-screen">
          <div role="status" style={{ display: "flex", flexDirection: "column" }}>
            <Room tone="confirmed" nav={<BackToPoints label={t("points")} />}>
              <p className="c-confirmed"><ConfirmedGlyph /><span className="c-kicker">{t("redeemed_label")}</span></p>
              <h1 ref={heading} tabIndex={-1} data-focus-target className="c-h1">{t("redeemed_title")}</h1>
            </Room>
          </div>
          <Paper>
            {reward && <RedeemedReceipt name={reward.name} cost={reward.cost} balanceAfter={balanceAfter} />}
            <div className="c-actions">
              <Link href="/cartera" className="c-btn">{t("to_points")}</Link>
              <Link href="/actividad" className="c-btn c-btn--outline">{t("to_activity")}</Link>
            </div>
          </Paper>
        </main>
      </div>
    );
  }

  if (state.kind === "ready" && reward) {
    return (
      <div className="c-ground">
        <main className="c-screen">
          <Room photo="bar" nav={<BackToPoints label={t("points")} />}>
            <p className="c-kicker">{t("cost", { points: formatPoints(reward.cost) })}</p>
            <h1 ref={heading} tabIndex={-1} data-focus-target className="c-h1">{reward.name}</h1>
            {eligibility && <p>{eligibility === "loading" ? t("valid_loading") : validFor(eligibility, t)}</p>}
            {reward.detail && <p className="c-soft">{reward.detail}</p>}
          </Room>
          <Paper>
            <dl className="c-facts">
              <div>
                <dt>{t("price")}</dt>
                <dd className="c-num">{t("cost", { points: formatPoints(reward.cost) })}</dd>
              </div>
              {balance !== null && balance >= reward.cost && (
                <div>
                  <dt>{t("will_have")}</dt>
                  <dd className="c-num">{t("cost", { points: formatPoints(balance - reward.cost) })}</dd>
                </div>
              )}
              {reward.quantity > 1 && (
                <div>
                  <dt>{t("includes")}</dt>
                  <dd className="c-num">{t("quantity", { count: reward.quantity })}</dd>
                </div>
              )}
            </dl>
            <p className="c-well c-small" style={{ marginTop: 12 }}>{t("ready_note", { seconds: REDEMPTION_SECONDS })}</p>
            <div className="c-actions" style={{ paddingTop: 16 }}>
              <button type="button" className="c-btn" onClick={onStart} data-target="redeem-start">{t("start")}</button>
            </div>
          </Paper>
        </main>
      </div>
    );
  }

  const message = MESSAGE[state.kind];
  const waiting = state.kind === "opening" || state.kind === "loading" || state.kind === "confirming";
  const canRetry = state.kind === "expired" || state.kind === "offline" || state.kind === "failed";
  const close = <Link href="/cartera" className="c-close" aria-label={t("close")}><CloseGlyph /></Link>;
  const title = (
    <>
      {reward && (
        <p className="c-kicker">{[t("cost", { points: formatPoints(reward.cost) }), reward.detail].filter(Boolean).join(" · ")}</p>
      )}
      <h1 ref={heading} tabIndex={-1} data-focus-target className="c-h1 c-h1--item">{reward?.name ?? t("title")}</h1>
    </>
  );

  if (state.kind === "active") {
    return (
      <div className="c-ground c-ground--dark">
        <main className="c-screen">
          <Room className="c-room--code" nav={<><span />{close}</>}>
            {title}
            <div className="c-code">
              <RedemptionTicket code={state.code} />
              <p className="c-soft c-small">{t("active_note")}</p>
            </div>
          </Room>
        </main>
      </div>
    );
  }

  return (
    <div className={`c-ground${waiting ? " c-ground--dark" : ""}`}>
      <main className="c-screen" aria-busy={waiting}>
        <Room photo={waiting ? undefined : "bar"} className={waiting ? "c-room--code" : ""} nav={<><span />{close}</>}>
          {waiting ? <span className="c-spinner" aria-hidden="true" /> : null}
          {title}
          {message && waiting && (
            <div className="c-state" role="status" style={{ paddingTop: 16 }}>
              <h2 className="c-h2">{t(message.title)}</h2>
              <p className="c-soft">{t(message.body)}</p>
            </div>
          )}
        </Room>
        {!waiting && message && (
          <Paper>
            <div className="c-state" role="status">
              <h2 className="c-h2">{t(message.title)}</h2>
              <p className="c-soft">{t(message.body)}</p>
            </div>
            <div className="c-actions">
              {canRetry && (
                <button type="button" className="c-btn" onClick={onRetry}>{t(state.kind === "expired" ? "another" : "retry")}</button>
              )}
              <Link href="/cartera" className={canRetry ? "c-btn c-btn--outline" : "c-btn"}>{t("to_points")}</Link>
            </div>
          </Paper>
        )}
      </main>
    </div>
  );
}

/** The live code. Same ticket as the member code, with the time left on its tear line. */
export function RedemptionTicket({ code }: { code: { url: string; code: string; seconds: number } }) {
  const t = useTranslations("redemption");
  const clock = `${Math.floor(code.seconds / 60)}:${String(code.seconds % 60).padStart(2, "0")}`;
  return (
    <Ticket
      code={<QRCodeSVG value={code.url} size={232} level="M" bgColor="#FFFFFF" fgColor="#241710" title={t("qr")} />}
      // The moving bar shows staff that the code is live and not a screenshot.
      tear={
        <span className="c-drain__bar" aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.min(1, code.seconds / REDEMPTION_SECONDS)})` }} />
        </span>
      }
    >
      <p className="c-soft c-small">{t("dictate")}</p>
      <p className="c-num c-ticket__number">{code.code.toUpperCase()}</p>
      <div className="c-ticket__foot" role="timer" aria-label={`${t("expires_in")} ${clock}`} style={{ paddingTop: 8 }}>
        <span aria-hidden="true">{t("expires_in")}</span>
        <span className="c-num c-drain__clock" aria-hidden="true">{clock}</span>
      </div>
    </Ticket>
  );
}

/** What was used and what is left, on the stub of the same ticket. */
export function RedeemedReceipt({ name, cost, balanceAfter }: { name: string; cost: number; balanceAfter: number | null }) {
  const t = useTranslations("redemption");
  return (
    <dl className="c-facts c-rise">
      <div>
        <dt>{name}</dt>
        <dd className="c-num">−{formatPoints(cost)}</dd>
      </div>
      {balanceAfter !== null && (
        <div>
          <dt>{t("left")}</dt>
          <dd className="c-num">{t("cost", { points: formatPoints(balanceAfter) })}</dd>
        </div>
      )}
    </dl>
  );
}

/** "Válida para Espresso: Americano, Cappuccino." and, if a name is missing, where to ask. */
function validFor({ section, items, complete }: Eligibility, t: ReturnType<typeof useTranslations<"redemption">>): string {
  const names = [section, items.join(", ")].filter(Boolean).join(": ");
  return [names && t("valid_for", { names }), !complete && t(names ? "valid_ask_more" : "valid_ask")].filter(Boolean).join(" ");
}

const MESSAGE: Partial<Record<RedemptionState["kind"], { title: string; body: string }>> = {
  opening: { title: "opening_title", body: "opening_body" },
  loading: { title: "loading_title", body: "loading_body" },
  confirming: { title: "confirming_title", body: "confirming_body" },
  expired: { title: "expired_title", body: "expired_body" },
  unavailable: { title: "unavailable_title", body: "unavailable_body" },
  offline: { title: "offline_title", body: "offline_body" },
  failed: { title: "failed_title", body: "failed_body" }
};

function BackToPoints({ label }: { label: string }) {
  return (
    <Link href="/cartera" className="c-back">
      <BackGlyph />
      {label}
    </Link>
  );
}

