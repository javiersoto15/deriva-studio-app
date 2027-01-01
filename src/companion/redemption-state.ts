import type { activeRedemption } from "./redemption";
import type { RedemptionStatus } from "./redemption-status";

export type ActiveCode = NonNullable<ReturnType<typeof activeRedemption>>;

export type RedemptionState =
  | { kind: "opening" }
  | { kind: "ready" }
  | { kind: "loading" }
  | { kind: "active"; code: ActiveCode }
  | { kind: "confirming" }
  | { kind: "expired" }
  | { kind: "unavailable" }
  | { kind: "offline" }
  | { kind: "failed" }
  | { kind: "redeemed" }
  | { kind: "leave" };

export type RedemptionInput = {
  /** The member asked for a code on this visit. */
  started: boolean;
  status: RedemptionStatus | undefined;
  rewardsLoaded: boolean;
  rewardsFailed: boolean;
  /** undefined while unknown or when the reward is not in the list. */
  available: boolean | undefined;
  active: ActiveCode | null;
  /** The code just ran out and the server may still confirm a debit. */
  confirming: boolean;
  fetching: boolean;
  failed: boolean;
  paused: boolean;
};

/**
 * Only the server's `redeemed` status means success. It is read before
 * affordability because a successful debit is what usually makes the reward
 * unaffordable. Expiry, a lower balance and a missing code never count.
 */
export function redemptionState(input: RedemptionInput): RedemptionState {
  if (input.started && input.status === "redeemed") return { kind: "redeemed" };

  if (!input.started) {
    if (input.rewardsLoaded) return input.available ? { kind: "ready" } : { kind: "leave" };
    if (input.paused) return { kind: "offline" };
    return input.rewardsFailed ? { kind: "failed" } : { kind: "opening" };
  }

  if (input.active && input.status !== "expired") return { kind: "active", code: input.active };
  if (input.paused) return { kind: "offline" };
  if (input.fetching) return { kind: "loading" };
  if (input.confirming && !input.failed) return { kind: "confirming" };
  // Checked before `expired`: without the points another code cannot be made.
  if (input.rewardsLoaded && !input.available) return { kind: "unavailable" };
  if (input.failed) return { kind: "failed" };
  return { kind: "expired" };
}
