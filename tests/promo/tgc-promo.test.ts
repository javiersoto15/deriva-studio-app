import assert from "node:assert/strict";
import test from "node:test";

import { claimStateFromStatus, parseRetryAfter, TGC_TERMS } from "../../src/lib/tgc-promo";

test("202 (including duplicates) is accepted and echoes the email", () => {
  assert.deepEqual(claimStateFromStatus(202, "a@b.cl"), { status: "accepted", email: "a@b.cl" });
});

test("400 maps to invalid, 410 to closed", () => {
  assert.deepEqual(claimStateFromStatus(400, "x"), { status: "invalid" });
  assert.deepEqual(claimStateFromStatus(410, "x"), { status: "closed" });
});

test("429 and 503 carry a retry delay, honoring Retry-After", () => {
  assert.deepEqual(claimStateFromStatus(429, "x"), { status: "throttled", retryAfter: 60 });
  assert.deepEqual(claimStateFromStatus(503, "x"), { status: "unavailable", retryAfter: 30 });
  assert.deepEqual(claimStateFromStatus(503, "x", "45"), { status: "unavailable", retryAfter: 45 });
});

test("unknown statuses are a generic error", () => {
  for (const s of [0, 401, 404, 500, 502]) {
    assert.deepEqual(claimStateFromStatus(s, "x"), { status: "error" }, String(s));
  }
});

test("Retry-After parsing falls back and clamps", () => {
  assert.equal(parseRetryAfter(null, 30), 30);
  assert.equal(parseRetryAfter("soon", 30), 30);
  assert.equal(parseRetryAfter("-4", 30), 30);
  assert.equal(parseRetryAfter("1", 30), 5);
  assert.equal(parseRetryAfter("9999", 30), 300);
});

test("the conditions state shop-only, one per email, single use and one month", () => {
  const all = TGC_TERMS.join(" ");
  assert.match(all, /por correo/);
  assert.match(all, /solo en el local: Magnere 1570, Local 105, Providencia/);
  assert.match(all, /Un solo uso/);
  assert.match(all, /un mes calendario desde que te inscribes/);
});
