import assert from "node:assert/strict";
import test from "node:test";

import { formatPoints, pointsProgress, signedPoints } from "../../src/companion/points";

const costs = [150, 600, 900, 1200, 1500];

test("progress runs from zero to the next reward and marks the ones already reached", () => {
  const progress = pointsProgress(742, costs);
  assert.equal(progress.next, 900);
  assert.equal(progress.missing, 158);
  assert.deepEqual(progress.marks, [150 / 900, 600 / 900]);
  assert.ok(Math.abs(progress.filled - 742 / 900) < 1e-9);
});

test("progress at a threshold aims at the following reward", () => {
  assert.equal(pointsProgress(600, costs).next, 900);
  assert.equal(pointsProgress(0, costs).missing, 150);
});

test("progress is full when every reward is reached or there are none", () => {
  assert.deepEqual(pointsProgress(1500, costs), { next: null, missing: 0, filled: 1, marks: [] });
  assert.equal(pointsProgress(40, []).next, null);
});

test("points use Chilean grouping and a real minus sign", () => {
  assert.equal(formatPoints(1200), "1.200");
  assert.equal(signedPoints(118), "+118");
  assert.equal(signedPoints(-1200), "−1.200");
});
