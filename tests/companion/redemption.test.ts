import assert from "node:assert/strict";
import test from "node:test";
import { activeRedemption } from "../../src/companion/redemption";

const base = "https://admin.example.test";
const token = { token: "example+token", short_code: "A1BC", expires_at: "2026-12-31T15:01:00Z" };
const expiry = Date.parse(token.expires_at);

test("QR and manual code share the same expiry and server values", () => {
  const active = activeRedemption(token, expiry - 1, base);
  assert.equal(active?.seconds, 1);
  assert.equal(active?.code, token.short_code);
  assert.equal(active?.url, base + "/redemptions/wallet?token=example%2Btoken&short_code=A1BC");
  assert.equal(activeRedemption(token, expiry, base), null);
  assert.equal(activeRedemption(token, expiry + 1, base), null);
});

test("no scannable fallback for missing or incomplete data", () => {
  for (const data of [undefined, { ...token, token: "" }, { ...token, short_code: "A" }, { ...token, expires_at: "invalid" }]) {
    assert.equal(activeRedemption(data, expiry - 1000, base), null);
  }
});
