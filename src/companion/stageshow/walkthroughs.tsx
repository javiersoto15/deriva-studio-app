"use client";

import { useTranslations } from "next-intl";
import { ReceiptClaimForm, useReceiptClaimLabels } from "../../../app/(companion)/sumar-visita/_components/ReceiptClaimForm";
import { RedemptionScreen } from "../redemption-ui/RedemptionScreen";
import { EarnedPoints } from "../ui/EarnedPoints";
import { BackGlyph } from "../ui/Glyphs";
import { PointsOverview } from "../ui/PointsOverview";
import { Screen, Walkthrough, type Play } from "./Walkthrough";

// One example visit told in three parts: 624 + 118 = 742, then 742 − 600 = 142.
const RECEIPT = "TEYW7E8GR4";
const AMOUNT = 11_890;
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
          <Screen>
            <div className="c-screen">
              <span className="c-back"><BackGlyph />{receipt("wallet")}</span>
              <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "4px 0 16px" }}>
                <p className="c-h1">{receipt("title")}</p>
              </div>
              <ReceiptClaimForm
                code={s.code}
                errorKey={null}
                pending={s.phase === "checking"}
                labels={labels}
                onCodeChange={nothing}
                onSubmit={nothing}
              />
            </div>
          </Screen>
          {s.phase === "earned" && <Screen enter="fade"><EarnedExample /></Screen>}
        </>
      )}
    </Walkthrough>
  );
}

function EarnedExample({ settled }: { settled?: boolean }) {
  const t = useTranslations("receiptClaim");
  return (
    <div className="c-screen">
      <span className="c-back"><BackGlyph />{t("wallet")}</span>
      <EarnedPoints points={EARNED} receipt={RECEIPT} amount={AMOUNT} balance={AFTER} settled={settled} />
      <div className="c-actions"><span className="c-btn" data-target="see-points">{t("view_points")}</span></div>
    </div>
  );
}

/* ---------- 2. points move towards a reward ---------- */
type Progress = { phase: "earned" | "points"; points: number };
const PROGRESS_START: Progress = { phase: "earned", points: BEFORE };
const PROGRESS_RESULT: Progress = { phase: "points", points: AFTER };

const playProgress: Play<Progress> = async (a, step) => {
  await a.wait(1400);
  a.mark("open");
  await a.click("see-points");
  a.put({ phase: "points" });
  await a.wait(1100);
  step(1);
  a.mark("count");
  a.put({ points: AFTER });
  await a.wait(3000);
  step(2);
  a.mark("redeemable");
  await a.wait(2600);
};

export function ProgressWalkthrough() {
  const t = useTranslations("howItWorks");
  const rewards = (Object.keys(COSTS) as (keyof typeof COSTS)[]).map((id) => ({ id, name: t(`reward_${id}`), cost: COSTS[id] }));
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
        <>
          <Screen><EarnedExample settled /></Screen>
          {s.phase === "points" && (
            <Screen enter="push">
              <div className="c-screen">
                <PointsOverview
                  points={s.points}
                  rewards={rewards.map((reward) => ({ ...reward, available: s.points >= reward.cost }))}
                />
              </div>
            </Screen>
          )}
        </>
      )}
    </Walkthrough>
  );
}

/* ---------- 3. a reward is redeemed at the bar ---------- */
type Redeem = { phase: "ready" | "loading" | "active" | "scanned" | "redeemed"; seconds: number };
const REDEEM_START: Redeem = { phase: "ready", seconds: 60 };
const REDEEM_RESULT: Redeem = { phase: "active", seconds: 57 };

const playRedeem: Play<Redeem> = async (a, step) => {
  await a.wait(1400);
  a.mark("start");
  await a.click("redeem-start");
  a.put({ phase: "loading" });
  await a.wait(900);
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
  const shared = {
    reward: { name: t("reward_coffee"), detail: "", quantity: 1, cost: COSTS.coffee },
    eligibility: { section: "Espresso", items: ["Americano", "Cappuccino"], complete: true },
    balance: AFTER,
    balanceAfter: AFTER - COSTS.coffee,
    onStart: nothing,
    onRetry: nothing
  };
  return (
    <Walkthrough
      name="redeem"
      title={t("redeem_title")}
      steps={[t("redeem_1"), t("redeem_2"), t("redeem_3")]}
      start={REDEEM_START}
      result={REDEEM_RESULT}
      play={playRedeem}
      dark={(s) => s.phase === "loading" || s.phase === "active" || s.phase === "scanned"}
    >
      {(s) => (
        <>
          <Screen><RedemptionScreen {...shared} state={{ kind: "ready" }} /></Screen>
          {s.phase !== "ready" && (
            <Screen enter="push" scan={s.phase === "scanned" || s.phase === "redeemed"}>
              <RedemptionScreen
                {...shared}
                state={
                  s.phase === "loading"
                    ? { kind: "loading" }
                    // The public menu, so a scanned example never looks like a real code.
                    : { kind: "active", code: { url: "https://derivastudio.cl/menu", code: "K7M4", seconds: s.seconds } }
                }
              />
            </Screen>
          )}
          {s.phase === "redeemed" && (
            <Screen enter="open"><RedemptionScreen {...shared} state={{ kind: "redeemed" }} /></Screen>
          )}
        </>
      )}
    </Walkthrough>
  );
}
