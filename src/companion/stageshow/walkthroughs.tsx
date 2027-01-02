"use client";

import { useTranslations } from "next-intl";
import { ReceiptClaimForm, useReceiptClaimLabels } from "../../../app/(companion)/sumar-visita/_components/ReceiptClaimForm";
import { formatPoints } from "../points";
import { RedeemedReceipt, RedemptionTicket } from "../redemption-ui/RedemptionScreen";
import { EarnedReceipt, EarnedSummary } from "../ui/EarnedPoints";
import { ConfirmedGlyph } from "../ui/Glyphs";
import { PointsBalance, RewardRow } from "../ui/Points";
import { Scene, Walkthrough, type Play } from "./Walkthrough";

// One example visit told in three parts: 624 + 118 = 742, then 742 − 600 = 142.
// Each part shows the object itself (receipt, balance, ticket), never a phone
// inside the phone that is already in the member's hand.
const RECEIPT = "TEYW7E8GR4";
const EARNED = 118;
const BEFORE = 624;
const AFTER = BEFORE + EARNED;
const COSTS = { milk: 150, coffee: 600, bakery: 900, flight: 1200, tasting: 1500 } as const;
const nothing = () => {};

/* ---------- 1. a receipt becomes points ---------- */
type Earn = { phase: "form" | "checking" | "earned"; code: string };
const EARN_START: Earn = { phase: "form", code: "" };
const EARN_RESULT: Earn = { phase: "earned", code: RECEIPT };

const playEarn: Play<Earn> = async (a, step) => {
  await a.wait(1400);
  a.mark("type");
  await a.click("receipt-code");
  await a.type("code", RECEIPT, { interval: 90 });
  await a.wait(500);
  step(1);
  a.mark("submit");
  await a.click("receipt-submit");
  a.put({ phase: "checking" });
  await a.wait(1700);
  step(2);
  a.mark("earned");
  a.put({ phase: "earned" });
  await a.wait(2600);
};

export function EarnWalkthrough() {
  const t = useTranslations("howItWorks");
  const receipt = useTranslations("receiptClaim");
  const labels = useReceiptClaimLabels();
  return (
    <Walkthrough
      name="earn"
      title={t("earn_title")}
      steps={[t("earn_1"), t("earn_2"), t("earn_3")]}
      start={EARN_START}
      result={EARN_RESULT}
      play={playEarn}
    >
      {(s) => (
        <>
          <Scene>
            <div className="c-card c-walk__object">
              <ReceiptClaimForm
                code={s.code}
                errorKey={null}
                pending={s.phase === "checking"}
                labels={{ ...labels, verificationNote: "" }}
                onCodeChange={nothing}
                onSubmit={nothing}
              />
            </div>
          </Scene>
          {s.phase === "earned" && (
            <Scene tone="confirmed" enter="open">
              <div className="c-walk__result c-room"><EarnedSummary points={EARNED} /></div>
              <div className="c-walk__sheet">
                <EarnedReceipt receipt={RECEIPT} amount={null} balance={AFTER} />
                <div className="c-actions">
                  <span className="c-btn">{receipt("view_points")}</span>
                  <span className="c-btn c-btn--outline">{receipt("another_code")}</span>
                </div>
              </div>
            </Scene>
          )}
        </>
      )}
    </Walkthrough>
  );
}

/* ---------- 2. points move towards a reward ---------- */
type Progress = { points: number };
const PROGRESS_START: Progress = { points: BEFORE };
const PROGRESS_RESULT: Progress = { points: AFTER };

const playProgress: Play<Progress> = async (a, step) => {
  await a.wait(1800);
  step(1);
  a.mark("count");
  a.put({ points: AFTER });
  await a.wait(3000);
  step(2);
  a.mark("redeemable");
  await a.click("redeem-coffee");
  await a.wait(2200);
};

export function ProgressWalkthrough() {
  const t = useTranslations("howItWorks");
  return (
    <Walkthrough
      name="progress"
      title={t("progress_title")}
      steps={[t("progress_1"), t("progress_2"), t("progress_3")]}
      start={PROGRESS_START}
      result={PROGRESS_RESULT}
      play={playProgress}
    >
      {(s) => (
        <Scene>
          <div className="c-walk__balance c-room"><PointsBalance points={s.points} costs={Object.values(COSTS)} /></div>
          <ul className="c-rewards c-walk__sheet">
            {(["coffee", "bakery"] as const).map((id) => (
              <RewardRow key={id} points={s.points} reward={{ id, name: t(`reward_${id}`), cost: COSTS[id], available: s.points >= COSTS[id] }} />
            ))}
          </ul>
        </Scene>
      )}
    </Walkthrough>
  );
}

/* ---------- 3. a reward is redeemed at the bar ---------- */
type Redeem = { phase: "ready" | "active" | "scanned" | "redeemed"; seconds: number };
const REDEEM_START: Redeem = { phase: "ready", seconds: 60 };
const REDEEM_RESULT: Redeem = { phase: "active", seconds: 57 };

const playRedeem: Play<Redeem> = async (a, step) => {
  await a.wait(1400);
  a.mark("start");
  await a.click("redeem-start");
  await a.wait(300);
  step(1);
  a.mark("code");
  a.put({ phase: "active" });
  for (let second = 59; second >= 56; second--) {
    await a.wait(1000);
    a.put({ seconds: second });
  }
  a.mark("scan");
  a.put({ phase: "scanned" });
  await a.wait(1000);
  step(2);
  a.mark("redeemed");
  a.put({ phase: "redeemed" });
  await a.wait(2800);
};

export function RedeemWalkthrough() {
  const t = useTranslations("howItWorks");
  const copy = useTranslations("redemption");
  const name = t("reward_coffee");
  return (
    <Walkthrough
      name="redeem"
      title={t("redeem_title")}
      steps={[t("redeem_1"), t("redeem_2"), t("redeem_3")]}
      start={REDEEM_START}
      result={REDEEM_RESULT}
      play={playRedeem}
    >
      {(s) => (
        <>
          <Scene>
            {s.phase === "ready" ? (
              <div className="c-card c-walk__object c-state">
                <p className="c-kicker">{copy("cost", { points: formatPoints(COSTS.coffee) })}</p>
                <p className="c-h1 c-h1--item">{name}</p>
                <span className="c-btn" data-target="redeem-start" style={{ marginTop: 12 }}>{copy("start")}</span>
              </div>
            ) : (
              <div className="c-walk__object" data-scan={s.phase === "active" ? undefined : true}>
                {/* The public menu, so a scanned example never looks like a real code. */}
                <RedemptionTicket code={{ url: "https://derivastudio.cl/menu", code: "K7M4", seconds: s.seconds }} />
              </div>
            )}
          </Scene>
          {s.phase === "redeemed" && (
            <Scene tone="confirmed" enter="open">
              <div className="c-walk__result c-room">
                <p className="c-confirmed"><ConfirmedGlyph /><span className="c-kicker">{copy("redeemed_label")}</span></p>
                <p className="c-h1">{copy("redeemed_title")}</p>
              </div>
              <div className="c-walk__sheet"><RedeemedReceipt name={name} cost={COSTS.coffee} balanceAfter={AFTER - COSTS.coffee} /></div>
            </Scene>
          )}
        </>
      )}
    </Walkthrough>
  );
}
