"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RewardTermsChanged, type RewardDetailed, useCompanionMenu, useMyRewards, usePointsBalance, useRedemptionToken } from "../../../../src/api/hooks";
import { activeRedemption } from "../../../../src/companion/redemption";
import { redemptionState } from "../../../../src/companion/redemption-state";
import { rewardEligibility } from "../../../../src/companion/reward-eligibility";
import { RedemptionScreen } from "../../../../src/companion/redemption-ui/RedemptionScreen";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";

const REDEMPTIONS_BASE_URL =
  process.env.NEXT_PUBLIC_REDEMPTIONS_BASE_URL ?? "https://admin.derivastudio.cl";

// A debit that staff began just before expiry can still land. useRedemptionToken
// keeps reading for 5 s, so hold "another code" back until that is settled.
const CONFIRM_MS = 6_000;

// Canjear: the member asks for the code at the counter, staff scan it, and the
// server status closes the screen. See redemptionState for the order of states.
export default function CanjearPage() {
  const router = useRouter();
  const rewardId = useParams<{ rewardId: string }>()?.rewardId ?? "";
  const locale = useActiveBackendLocale();
  const rewardsQuery = useMyRewards(locale);
  // Names only. The code never waits for the menu.
  const menu = useCompanionMenu(locale);
  const current = rewardsQuery.data?.rewards.find((r) => r.id === rewardId);

  // Stays on once the member starts: after the debit the reward turns
  // unaffordable, and the status must keep being read.
  const [snapshot, setSnapshot] = useState<RewardDetailed | null>(null);
  const confirmed = snapshot?.id === rewardId ? snapshot : null;
  const started = confirmed !== null;
  const reward = confirmed ?? current;
  const tokenQuery = useRedemptionToken(rewardId, confirmed);
  const token = tokenQuery.data;
  // The hook hides the code once it closes, so remember when it expired.
  const [expiresAt, setExpiresAt] = useState<string>();
  if (token && token.expires_at !== expiresAt) setExpiresAt(token.expires_at);
  const now = useClock(expiresAt ? Date.parse(expiresAt) + CONFIRM_MS : 0);
  const settled = tokenQuery.isSuccess && tokenQuery.fetchStatus === "idle";

  const state = redemptionState({
    started,
    status: tokenQuery.redemptionStatus,
    rewardsLoaded: Boolean(rewardsQuery.data),
    rewardsFailed: rewardsQuery.isError,
    available: reward?.available,
    // A live code stays up if the balance refreshes first: the server status,
    // not affordability, decides what happened to it.
    active: settled ? activeRedemption(token, now, REDEMPTIONS_BASE_URL) : null,
    confirming: expiresAt !== undefined && now < Date.parse(expiresAt) + CONFIRM_MS,
    fetching: tokenQuery.isFetching || (started && tokenQuery.isPending),
    failed: tokenQuery.isError,
    paused: started ? tokenQuery.isPaused : rewardsQuery.isPaused
  });

  const leave = state.kind === "leave" || tokenQuery.error instanceof RewardTermsChanged;
  useEffect(() => {
    if (leave) router.replace("/cartera");
  }, [leave, router]);

  const redeemed = state.kind === "redeemed";
  const balance = usePointsBalance();
  const [redeemedAt, setRedeemedAt] = useState<number | null>(null);
  useEffect(() => {
    if (redeemed) setRedeemedAt(Date.now());
  }, [redeemed]);

  const retry = () => void (started ? tokenQuery.refetch() : rewardsQuery.refetch());

  return (
    <RedemptionScreen
      state={leave ? { kind: "opening" } : state}
      reward={
        reward
          ? {
              name: reward.name,
              detail: reward.expires_at ? reward.expiry_label : "",
              quantity: reward.item_quantity,
              cost: reward.points_cost
            }
          : null
      }
      eligibility={
        !reward ? null : menu.isLoading && rewardEligibility(reward, undefined) ? "loading" : rewardEligibility(reward, menu.data)
      }
      balance={balance.data?.available_points ?? null}
      balanceAfter={
        redeemedAt !== null && balance.dataUpdatedAt >= redeemedAt && balance.data
          ? balance.data.available_points
          : null
      }
      onStart={() => { if (current?.available) setSnapshot(current); }}
      onRetry={retry}
    />
  );
}

/** Current time, refreshed every second up to `until` and when the app returns. */
function useClock(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      setNow(Date.now());
      const remaining = until - Date.now();
      if (remaining > 0) timer = window.setTimeout(tick, Math.min(1000, remaining));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [until]);
  return now;
}
