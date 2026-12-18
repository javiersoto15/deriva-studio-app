import assert from "node:assert/strict";
import test from "node:test";

import { createVisitorThrottle, trustedClientIp } from "../../src/lib/visitor-throttle";

const MIN = 60_000;

test("allows a shared-WiFi burst of 20 a minute, then throttles with an exact delay", () => {
  const t = createVisitorThrottle({ windowMs: MIN, max: 20, maxKeys: 100 });
  for (let i = 0; i < 20; i++) assert.deepEqual(t.hit("1.2.3.4", i * 1000), { ok: true }, `hit ${i}`);
  const blocked = t.hit("1.2.3.4", 20_000);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) assert.equal(blocked.retryAfter, 40); // first hit at 0 leaves at 60 s
  assert.equal(t.hit("1.2.3.4", 60_001).ok, true);
});

test("addresses are independent and the window slides", () => {
  const t = createVisitorThrottle({ windowMs: MIN, max: 2, maxKeys: 100 });
  t.hit("a", 0);
  t.hit("a", 1);
  assert.equal(t.hit("a", 2).ok, false);
  assert.equal(t.hit("b", 2).ok, true);
  assert.equal(t.hit("a", MIN + 1).ok, true);
});

test("memory stays bounded under many distinct addresses", () => {
  const t = createVisitorThrottle({ windowMs: MIN, max: 2, maxKeys: 50 });
  for (let i = 0; i < 1000; i++) t.hit(`10.0.${i >> 8}.${i & 255}`, i);
  assert.ok(t.size() <= 50, `size ${t.size()}`);
});

test("trusted client IP prefers Vercel's header and takes the first hop", () => {
  const h = (m: Record<string, string>) => (n: string) => m[n] ?? null;
  assert.equal(trustedClientIp(h({ "x-vercel-forwarded-for": "9.9.9.9", "x-real-ip": "1.1.1.1" })), "9.9.9.9");
  assert.equal(trustedClientIp(h({ "x-forwarded-for": "5.5.5.5, 10.0.0.1" })), "5.5.5.5");
  assert.equal(trustedClientIp(h({})), null);
});
