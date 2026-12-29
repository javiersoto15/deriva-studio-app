import assert from "node:assert/strict";
import test from "node:test";
import {
  PEG_ANGLES,
  SEGMENTS,
  SEGMENT_STARTS,
  segmentAtRotation,
  spinAngleAt,
  spinDuration,
  spinPlan,
  landingRotation,
  parseSpinBody,
  purchaseCodeFromInput,
  readCachedResult,
  requestStateFromResponse,
  parseGrantBody,
  readSavedGrant,
  serializeGrant,
  isGrantExpired,
  isAcceptableEmail,
  safeQrUrl,
  serializeResult,
  spinStateFromResponse,
  formatChance,
  parseStatusBody,
  statusStateFromResponse,
  statusToWire,
  RULETA_TERMS,
  type RuletaOutcome
} from "../../src/lib/tgc-ruleta";
import { santiagoDay } from "../../src/lib/santiago";

test("wheel slices sum to 360 and prize slices are thin", () => {
  assert.equal(SEGMENTS.reduce((a, s) => a + s.deg, 0), 360);
  const prizeDeg = SEGMENTS.filter((s) => s.outcome !== "none").reduce((a, s) => a + s.deg, 0);
  assert.ok(prizeDeg / 360 < 0.2, "prize slices must not read as even odds");
});

test("landing rotation always stops on the server's outcome", () => {
  const outcomes: RuletaOutcome[] = ["legendary", "rare", "none"];
  for (const o of outcomes) {
    let from = 0;
    for (let i = 0; i < 200; i++) {
      const pick = i / 200;
      const r = landingRotation(o, from, pick);
      assert.equal(SEGMENTS[segmentAtRotation(r)].outcome, o, `${o} pick=${pick}`);
      assert.ok(r >= from + 6 * 360, "spins at least six turns");
      from = r;
    }
  }
});

test("spin timeline ends exactly on the target, through every overshoot", () => {
  const outcomes: RuletaOutcome[] = ["legendary", "rare", "none"];
  for (const reduced of [false, true]) {
    for (const o of outcomes) {
      let from = 0;
      for (let i = 0; i < 120; i++) {
        const to = landingRotation(o, from, i / 120, reduced ? 1 : 6);
        const plan = spinPlan(from, to, reduced);
        const end = spinDuration(plan);
        assert.equal(spinAngleAt(plan, 0), from);
        assert.equal(spinAngleAt(plan, end), to);
        assert.equal(spinAngleAt(plan, end + 5000), to);
        // The settle never shows a different face than the result.
        const target = segmentAtRotation(to);
        assert.equal(SEGMENTS[target].outcome, o);
        for (let ms = end - plan.settleMs - (reduced ? 0 : 400); ms <= end; ms += 16) {
          assert.equal(segmentAtRotation(spinAngleAt(plan, ms)), target, `${o} at ${ms}ms`);
        }
        from = to;
      }
    }
  }
});

test("spin run decelerates without reversing", () => {
  const plan = spinPlan(40, landingRotation("rare", 40, 0.3));
  let prev = spinAngleAt(plan, plan.windupMs);
  let prevStep = Infinity;
  for (let ms = plan.windupMs + 16; ms <= plan.windupMs + plan.runMs; ms += 16) {
    const a = spinAngleAt(plan, ms);
    const step = a - prev;
    assert.ok(step >= 0, "never runs backwards mid-spin");
    assert.ok(step <= prevStep + 1e-9, "friction only slows it down");
    prevStep = step;
    prev = a;
  }
});

test("pegs sit on every slice boundary, inside the rim", () => {
  for (const start of SEGMENT_STARTS) assert.ok(PEG_ANGLES.includes(start));
  assert.ok(PEG_ANGLES.every((a) => a >= 0 && a < 360));
  assert.equal(new Set(PEG_ANGLES).size, PEG_ANGLES.length);
});

test("purchase code: trimmed letters, digits and hyphens, 1-64", () => {
  assert.equal(purchaseCodeFromInput("  TX-9F3A2  "), "TX-9F3A2");
  assert.equal(purchaseCodeFromInput("3f2b6c1e-8a4d-4c2b-9e7f-1a2b3c4d5e6f"), "3f2b6c1e-8a4d-4c2b-9e7f-1a2b3c4d5e6f");
  assert.equal(purchaseCodeFromInput("A"), "A");
  assert.equal(purchaseCodeFromInput("x".repeat(64)), "x".repeat(64));
  assert.equal(purchaseCodeFromInput("x".repeat(65)), null);
  assert.equal(purchaseCodeFromInput(""), null);
  assert.equal(purchaseCodeFromInput("   "), null);
  assert.equal(purchaseCodeFromInput("AB 12"), null);
  assert.equal(purchaseCodeFromInput("AB_12"), null);
  assert.equal(purchaseCodeFromInput("https://x.cl/r/1"), null);
  assert.equal(purchaseCodeFromInput("ÑANDU-1"), null);
  assert.equal(purchaseCodeFromInput(42), null);
});

const grantBody = { token: "tok_abcdef123456", expires_at: "2026-12-20T15:10:00Z", replay: false };

test("request status mapping: 200 hands back a turn, never an email", () => {
  assert.deepEqual(requestStateFromResponse(200, grantBody), {
    status: "granted",
    grant: { token: "tok_abcdef123456", expiresAt: "2026-12-20T15:10:00Z", replay: false }
  });
  assert.equal(requestStateFromResponse(200, { ...grantBody, replay: true }).status, "granted");
  assert.equal(requestStateFromResponse(202, { status: "accepted" }).status, "error");
  assert.equal(requestStateFromResponse(400, null).status, "invalid");
  assert.deepEqual(requestStateFromResponse(422, null), { status: "purchase" });
  assert.equal(requestStateFromResponse(409, null).status, "soldout");
  assert.equal(requestStateFromResponse(410, null).status, "closed");
  assert.deepEqual(requestStateFromResponse(429, null, "60"), { status: "throttled", retryAfter: 60 });
  assert.deepEqual(requestStateFromResponse(503, null), { status: "unavailable", retryAfter: 30 });
  assert.equal(requestStateFromResponse(500, null).status, "error");
});

test("grant body: malformed tokens, dates or replay flags are rejected", () => {
  for (const bad of [
    null,
    {},
    { ...grantBody, token: "short" },
    { ...grantBody, token: "<script>alert(1)</script>" },
    { ...grantBody, expires_at: "mañana" },
    { ...grantBody, replay: "false" },
    { token: grantBody.token, expires_at: grantBody.expires_at }
  ]) {
    assert.equal(parseGrantBody(bad), null, JSON.stringify(bad));
  }
});

test("saved grant survives a reload only while it is valid", () => {
  const g = parseGrantBody(grantBody)!;
  const raw = serializeGrant(g);
  const before = Date.parse("2026-12-20T15:00:00Z");
  const after = Date.parse("2026-12-20T15:10:01Z");
  assert.deepEqual(readSavedGrant(raw, before), g);
  assert.equal(readSavedGrant(raw, after), null);
  assert.equal(isGrantExpired(g, after), true);
  assert.equal(readSavedGrant("{not json", before), null);
  assert.equal(readSavedGrant(null, before), null);
});

test("emails with wildcard characters are refused before Go", () => {
  assert.equal(isAcceptableEmail("ana@correo.cl"), true);
  assert.equal(isAcceptableEmail("*@correo.cl"), false);
  assert.equal(isAcceptableEmail("an?a@correo.cl"), false);
});

test("spin status mapping, including 403 as a bad link", () => {
  assert.equal(spinStateFromResponse(400, null).status, "badlink");
  assert.equal(spinStateFromResponse(403, null).status, "badlink");
  assert.equal(spinStateFromResponse(409, null).status, "soldout");
  assert.equal(spinStateFromResponse(410, null).status, "closed");
  assert.deepEqual(spinStateFromResponse(503, null, "30"), { status: "unavailable", retryAfter: 30 });
  assert.equal(spinStateFromResponse(502, null).status, "error");
});

test("no false wins: malformed or unredeemable bodies are errors", () => {
  assert.equal(spinStateFromResponse(200, { outcome: "jackpot" }).status, "error");
  assert.equal(spinStateFromResponse(200, null).status, "error");
  assert.equal(spinStateFromResponse(200, { outcome: "legendary", replay: false }).status, "error");
  assert.equal(
    spinStateFromResponse(200, { outcome: "rare", qr_payload_url: "https://evil.example/r/1" }).status,
    "error"
  );
  const none = spinStateFromResponse(200, { outcome: "none", replay: false });
  assert.deepEqual(none, { status: "result", result: { outcome: "none", replay: false } });
});

test("win body keeps code, our-domain QR and expiry", () => {
  const r = parseSpinBody({
    outcome: "legendary",
    replay: true,
    short_code: "TEST-1234-5678",
    qr_payload_url: "https://admin.derivastudio.cl/redemptions/opaque123",
    expires_at: "2026-12-19T23:00:00Z"
  });
  assert.deepEqual(r, {
    outcome: "legendary",
    replay: true,
    shortCode: "TEST-1234-5678",
    qrPayloadUrl: "https://admin.derivastudio.cl/redemptions/opaque123",
    expiresAt: "2026-12-19T23:00:00Z"
  });
  assert.equal(safeQrUrl("http://admin.derivastudio.cl/x"), undefined);
  assert.equal(safeQrUrl("https://derivastudio.cl.evil.com/x"), undefined);
});

test("cached result only survives within the same Santiago day", () => {
  const sat = new Date("2026-12-19T22:00:00Z"); // 19:00 Santiago (UTC-3)
  const sun = new Date("2026-12-20T15:00:00Z");
  assert.equal(santiagoDay(sat), "2026-12-19");
  const raw = serializeResult(
    { outcome: "rare", replay: false, shortCode: "TEST-1234-5678" },
    sat
  );
  assert.equal(readCachedResult(raw, sat)?.outcome, "rare");
  assert.equal(readCachedResult(raw, sat)?.replay, true);
  assert.equal(readCachedResult(raw, sun), null, "Saturday's prize never shows on Sunday");
  assert.equal(readCachedResult("{bad json", sat), null);
});

test("an expired prize is hidden on reload", () => {
  const morning = new Date("2026-12-19T15:00:00Z"); // 12:00 Santiago
  const late = new Date("2026-12-19T23:30:00Z"); // 20:30 Santiago, same day
  const raw = serializeResult(
    { outcome: "legendary", replay: false, shortCode: "TEST-1234-5678", expiresAt: "2026-12-19T23:00:00Z" },
    morning
  );
  assert.equal(readCachedResult(raw, morning)?.outcome, "legendary");
  assert.equal(readCachedResult(raw, late), null);
});

// — Live status (150-spin hard cap) ————————————————————————————————

const fresh150 = {
  spin_limit: 150,
  spins_left: 150,
  legendary_left: 5,
  rare_left: 5,
  legendary_probability: 0.03333333333333333,
  rare_probability: 0.03333333333333333,
  win_probability: 0.06666666666666667,
  sold_out: false
};

test("status: the opening contract parses and round-trips", () => {
  const s = parseStatusBody(fresh150);
  assert.ok(s);
  assert.equal(s.spinsLeft, 150);
  assert.equal(s.soldOut, false);
  assert.deepEqual(statusToWire(s), fresh150);
});

test("status: malformed bodies are rejected, never shown as odds", () => {
  for (const bad of [
    null,
    {},
    { ...fresh150, spin_limit: 0 },
    { ...fresh150, spins_left: 151 },
    { ...fresh150, spins_left: -1 },
    { ...fresh150, legendary_left: 2.5 },
    { ...fresh150, win_probability: 1.2 },
    { ...fresh150, rare_probability: "0.03" },
    { ...fresh150, sold_out: "false" }
  ]) {
    assert.equal(parseStatusBody(bad), null, JSON.stringify(bad));
  }
});

test("status: sold out drops every chance, even if numbers came along", () => {
  const s = parseStatusBody({ ...fresh150, legendary_left: 0, rare_left: 0, sold_out: true });
  assert.ok(s);
  assert.equal(s.soldOut, true);
  assert.equal(s.winProbability, null);
  assert.equal(s.legendaryProbability, null);
  // No spins left also means no new play, whatever the flag says.
  const capped = parseStatusBody({ ...fresh150, spins_left: 0 });
  assert.equal(capped?.soldOut, true);
  // Probabilities may be absent once sold out.
  const bare = parseStatusBody({ spin_limit: 150, spins_left: 40, legendary_left: 0, rare_left: 0, sold_out: true });
  assert.equal(bare?.soldOut, true);
});

test("status: an empty tier shows 0 % even if Go sent a number", () => {
  const s = parseStatusBody({ ...fresh150, legendary_left: 0, legendary_probability: 0.02 });
  assert.equal(s?.legendaryProbability, 0);
  assert.equal(s?.soldOut, false);
});

test("status: HTTP mapping", () => {
  assert.equal(statusStateFromResponse(200, fresh150).status, "live");
  assert.equal(statusStateFromResponse(200, { nope: 1 }).status, "unavailable");
  assert.equal(statusStateFromResponse(410, null).status, "closed");
  assert.equal(statusStateFromResponse(503, null).status, "unavailable");
  assert.equal(statusStateFromResponse(500, null).status, "unavailable");
});

test("formatChance writes Chilean percentages", () => {
  const nb = (x: string) => x.replace(/\u00a0/g, " ");
  assert.equal(nb(formatChance(0.03333333333333333)), "3,3%");
  assert.equal(nb(formatChance(0.06666666666666667)), "6,7%");
  assert.equal(nb(formatChance(0)), "0%");
  assert.equal(nb(formatChance(1)), "100%");
  assert.equal(nb(formatChance(0.5)), "50,0%");
  assert.equal(nb(formatChance(0.0001)), "<0,1%");
});

test("terms state the Sunday cap, prizes, and no links or emails", () => {
  const all = RULETA_TERMS.join(" ");
  assert.match(all, /domingo 20 de diciembre hay 150 giros/);
  assert.match(all, /5 pulls legendarios y 5 raros/);
  assert.match(all, /cambian después de cada giro completado/);
  assert.match(all, /no reserva un premio ni un giro/);
  assert.match(all, /sin una oportunidad nueva/);
  assert.doesNotMatch(all, /enlace|te enviamos/i);
  assert.match(all, /compra de hoy en Deriva/);
});
