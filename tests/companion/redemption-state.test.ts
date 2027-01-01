import assert from "node:assert/strict";
import test from "node:test";
import { redemptionState, type RedemptionInput } from "../../src/companion/redemption-state";

const code = { url: "https://admin.example.test/r", code: "K7M4", seconds: 47 };
const base: RedemptionInput = {
  started: true,
  status: undefined,
  rewardsLoaded: true,
  rewardsFailed: false,
  available: true,
  active: null,
  confirming: false,
  fetching: false,
  failed: false,
  paused: false
};
const kind = (change: Partial<RedemptionInput>) => redemptionState({ ...base, ...change }).kind;

test("a redeemed code shows success even when the reward is no longer affordable", () => {
  assert.equal(kind({ status: "redeemed", available: false }), "redeemed");
  assert.equal(kind({ status: "redeemed", available: false, paused: true, failed: true }), "redeemed");
});

test("expiry or a lower balance never reads as success", () => {
  assert.equal(kind({ status: "expired" }), "expired");
  assert.equal(kind({ status: "expired", active: code }), "expired");
  assert.equal(kind({ status: "active" }), "expired");
  assert.equal(kind({ status: undefined, available: false }), "unavailable");
});

test("a success left from an earlier visit does not show before a new code is asked for", () => {
  assert.equal(kind({ started: false, status: "redeemed" }), "ready");
});

test("a live code stays on screen while the balance or connection changes", () => {
  assert.equal(kind({ status: "active", active: code }), "active");
  assert.equal(kind({ status: "active", active: code, paused: true }), "active");
});

test("before a code is asked for, an unknown or unaffordable reward leaves the page", () => {
  assert.equal(kind({ started: false }), "ready");
  assert.equal(kind({ started: false, available: false }), "leave");
  assert.equal(kind({ started: false, available: undefined }), "leave");
  assert.equal(kind({ started: false, rewardsLoaded: false }), "opening");
  assert.equal(kind({ started: false, rewardsLoaded: false, rewardsFailed: true }), "failed");
  assert.equal(kind({ started: false, rewardsLoaded: false, paused: true }), "offline");
});

test("waiting, offline and failure are separate", () => {
  assert.equal(kind({ fetching: true }), "loading");
  assert.equal(kind({ paused: true }), "offline");
  assert.equal(kind({ failed: true }), "failed");
});

test("another code is held back while a last-second debit can still land", () => {
  assert.equal(kind({ status: "expired", confirming: true }), "confirming");
  assert.equal(kind({ status: "redeemed", confirming: true }), "redeemed");
  assert.equal(kind({ status: "expired", confirming: true, fetching: true }), "loading");
});
