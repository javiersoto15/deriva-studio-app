import assert from "node:assert/strict";
import test from "node:test";

import { formatRewardDate, personalStart, redeemWhere } from "../../src/lib/reward-display";

test("expiry shows the year across Dec → Jan, in Santiago time", () => {
  // 2027-01-19 16:00Z = 13:00 Santiago (UTC-3, summer time)
  assert.equal(formatRewardDate("2027-01-19T16:00:00Z"), "19/01/2027 13:00");
  assert.equal(formatRewardDate("2026-12-19T14:05:00Z"), "19/12/2026 11:05");
});

test("empty and invalid dates do not throw", () => {
  assert.equal(formatRewardDate(undefined), "");
  assert.equal(formatRewardDate("nope"), "nope");
});

const EVENT = "2026-12-19T14:00:00Z";
const CLAIM = "2026-12-20T18:30:00Z";

test("tgc-2026 starts each person's month at issued_at", () => {
  assert.equal(personalStart({ campaign_id: "tgc-2026", valid_from: EVENT, issued_at: CLAIM }), CLAIM);
});

test("other campaigns keep valid_from", () => {
  assert.equal(personalStart({ campaign_id: "apertura-2026", valid_from: EVENT, issued_at: CLAIM }), EVENT);
  assert.equal(personalStart({ valid_from: EVENT, issued_at: CLAIM }), EVENT);
});

test("shop-only line is tgc-2026 only and never duplicates the description", () => {
  assert.match(redeemWhere({ campaign_id: "tgc-2026" }) ?? "", /Magnere 1570, Local 105/);
  // Roulette packs have their own campaign ids and are handed over at the cart.
  assert.equal(redeemWhere({ campaign_id: "tgc-roulette-2026-12-19" }), null);
  assert.equal(personalStart({ campaign_id: "tgc-roulette-2026-12-20", valid_from: "A", issued_at: "B" }), "A");
  assert.equal(
    redeemWhere({ campaign_id: "tgc-2026", reward_description: "Canje solo en Magnere 1570 Local 105, Providencia." }),
    null
  );
  assert.equal(redeemWhere({ campaign_id: "apertura-2026" }), null);
});
