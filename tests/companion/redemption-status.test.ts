import assert from "node:assert/strict";
import test from "node:test";
import { watchRedemption, type RedemptionStatus } from "../../src/companion/redemption-status";

const future = () => new Date(Date.now() + 60000).toISOString();

test("only staff confirmation closes a live code as redeemed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const seen: RedemptionStatus[] = [];
  let calls = 0;
  const stop = watchRedemption(future(), async () => {
    calls++;
    if (calls === 1) throw new Error("offline");
    return calls === 2 ? "active" : "redeemed";
  }, (s) => seen.push(s));
  await Promise.resolve();
  assert.deepEqual(seen, []);
  t.mock.timers.tick(5000);
  await Promise.resolve();
  t.mock.timers.tick(3000);
  await Promise.resolve();
  t.mock.timers.tick(15000);
  assert.deepEqual(seen, ["active", "redeemed"]);
  assert.equal(calls, 3);
  stop();
});

test("replaced code ignores a late success", async () => {
  const seen: RedemptionStatus[] = [];
  const stop = watchRedemption(future(), async () => "redeemed", (s) => seen.push(s));
  stop();
  await Promise.resolve();
  assert.deepEqual(seen, []);
});

test("expiry does not imply a debit", async () => {
  const seen: RedemptionStatus[] = [];
  const stop = watchRedemption(future(), async () => "expired", (s) => seen.push(s));
  await Promise.resolve();
  assert.deepEqual(seen, ["expired"]);
  stop();
});

test("a staff debit committed just after expiry is still confirmed", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 10000 });
  const seen: RedemptionStatus[] = [];
  const stop = watchRedemption(new Date(10000).toISOString(),
    async () => Date.now() >= 14500 ? "redeemed" : "expired",
    (status) => seen.push(status));
  await Promise.resolve();
  for (let i = 0; i < 6; i++) {
    t.mock.timers.tick(1000);
    await Promise.resolve();
  }
  assert.deepEqual(seen, [...Array(5).fill("expired"), "redeemed"]);
  stop();
});
