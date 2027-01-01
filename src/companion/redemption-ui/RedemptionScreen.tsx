import Link from "next/link";
import { useTranslations } from "next-intl";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef } from "react";
import type { RedemptionState } from "../redemption-state";
import { formatPoints } from "../points";
import type { Eligibility } from "../reward-eligibility";
import { BackGlyph, CloseGlyph, ConfirmedGlyph } from "../ui/Glyphs";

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
          <BackToPoints label={t("points")} />
          <div className="c-state c-state--top" role="status">
            <p className="c-confirmed">
              <ConfirmedGlyph />
              {t("redeemed_label")}
            </p>
            <h1 ref={heading} tabIndex={-1} data-focus-target className="c-h1 c-h1--big">
              {t("redeemed_title")}
            </h1>
            {reward && (
              <dl className="c-facts c-rise" style={{ marginTop: 10 }}>
                <div>
                  <dt>{reward.name}</dt>
                  <dd className="c-num">−{formatPoints(reward.cost)}</dd>
                </div>
                {balanceAfter !== null && (
                  <div>
                    <dt>{t("left")}</dt>
                    <dd className="c-num">{t("cost", { points: formatPoints(balanceAfter) })}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>
          <div className="c-actions">
            <Link href="/cartera" className="c-btn">{t("to_points")}</Link>
            <Link href="/actividad" className="c-btn c-btn--outline">{t("to_activity")}</Link>
          </div>
        </main>
      </div>
    );
  }

  if (state.kind === "ready" && reward) {
    return (
      <div className="c-ground">
        <main className="c-screen">
          <BackToPoints label={t("points")} />
          <div className="c-state" style={{ paddingTop: 24 }}>
            <h1 ref={heading} tabIndex={-1} data-focus-target className="c-h1">{reward.name}</h1>
            {eligibility && <p>{eligibility === "loading" ? t("valid_loading") : validFor(eligibility, t)}</p>}
            {reward.detail && <p className="c-soft">{reward.detail}</p>}
            <dl className="c-facts" style={{ marginTop: 10 }}>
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
          </div>
          <div className="c-actions">
            <p className="c-soft c-small">{t("ready_note", { seconds: REDEMPTION_SECONDS })}</p>
            <button type="button" className="c-btn" onClick={onStart} data-target="redeem-start">{t("start")}</button>
          </div>
        </main>
      </div>
    );
  }

  const message = MESSAGE[state.kind];
  const waiting = state.kind === "opening" || state.kind === "loading" || state.kind === "confirming";
  const canRetry = state.kind === "expired" || state.kind === "offline" || state.kind === "failed";

  return (
    <div className="c-ground c-ground--dark">
      <main className="c-screen c-screen--dark" aria-busy={waiting}>
        <header className="c-code-head">
          <div>
            <h1 ref={heading} tabIndex={-1} data-focus-target className="c-h1 c-h1--code">
              {reward?.name ?? t("title")}
            </h1>
            {reward && (
              <p className="c-soft">
                {[reward.detail, t("cost", { points: formatPoints(reward.cost) })].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
          <Link href="/cartera" className="c-close" aria-label={t("close")}>
            <CloseGlyph />
          </Link>
        </header>

        {state.kind === "active" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18, paddingTop: 18 }}>
            <div className="c-qr">
              <QRCodeSVG value={state.code.url} size={232} level="M" bgColor="#FFFFFF" fgColor="#241710" title={t("qr")} />
              <div style={{ textAlign: "center" }}>
                <p className="c-soft c-small">{t("dictate")}</p>
                <p className="c-num c-qr__code">{state.code.code.toUpperCase()}</p>
              </div>
            </div>
            <Drain seconds={state.code.seconds} label={t("expires_in")} />
            <p className="c-soft c-small">{t("active_note")}</p>
          </div>
        ) : (
          <div className="c-state" role="status">
            {waiting && <span className="c-spinner" aria-hidden="true" />}
            {message && (
              <>
                <h2 className="c-h1 c-h1--code">{t(message.title)}</h2>
                <p className="c-soft">{t(message.body)}</p>
              </>
            )}
          </div>
        )}

        {(canRetry || state.kind === "unavailable") && (
          <div className="c-actions">
            {canRetry && (
              <button type="button" className="c-btn c-btn--cream" onClick={onRetry}>
                {t(state.kind === "expired" ? "another" : "retry")}
              </button>
            )}
            <Link href="/cartera" className={canRetry ? "c-btn c-btn--outline" : "c-btn c-btn--cream"}>
              {t("to_points")}
            </Link>
          </div>
        )}
      </main>
    </div>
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

/** The moving bar shows staff that the code is live and not a screenshot. */
export function Drain({ seconds, label }: { seconds: number; label: string }) {
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="c-drain" role="timer" aria-label={`${label} ${clock}`}>
      <div className="c-drain__row" aria-hidden="true">
        <span>{label}</span>
        <span className="c-num">{clock}</span>
      </div>
      <div className="c-drain__bar" aria-hidden="true">
        <span style={{ transform: `scaleX(${Math.min(1, seconds / REDEMPTION_SECONDS)})` }} />
      </div>
    </div>
  );
}

