// Trading Fest (TGC) prize roulette — /ruleta. Shared facts, the pure mapping
// from the Go endpoints' HTTP status to UI states, and the wheel geometry.
// Free of server-only imports so tests and the client page can both use it.
//
// BACKEND CONTRACT (owned by 13_companion_backend — Go decides everything):
//   POST /public/campaigns/tgc/roulette/request  JSON { email, transaction_code }
//     200 { token, expires_at (RFC3339), replay } — no-store. No email is
//     sent: the token comes straight back and the visitor spins right here.
//     replay=true: this exact email + receipt already has a grant/result
//     (e.g. after sellout); /spin returns that result, never a new chance.
//     400 invalid email · 422 purchase/email invalid or already used
//     (generic) · 409 sold out · 410 closed · 429 / 503 retry-after
//   GET  /public/campaigns/tgc/roulette/status   (no auth, never cached)
//     200 { spin_limit, spins_left, legendary_left, rare_left,
//           legendary_probability, rare_probability, win_probability,
//           sold_out }  — probabilities are fractions 0..1 for the NEXT spin
//     410 outside hours · 503 unavailable. Read via /api/ruleta/status.
//   POST /public/campaigns/tgc/roulette/spin     JSON { token }
//     200 { outcome: "legendary"|"rare"|"none", replay: boolean,
//           short_code?, qr_payload_url?, expires_at? }
//   400 invalid · 403 expired/invalid token · 409 sold out · 410 closed
//   429 throttled · 503 unavailable (retry after ~30 s)
// The server picks the outcome; the wheel only animates to what it returned.

import { DEFAULT_RETRY_AFTER_S, parseRetryAfter } from "./tgc-promo";

/**
 * Tab-scoped (sessionStorage) copy of the current grant, so a reload doesn't
 * lose an unspun turn. Never localStorage, a cookie, a URL or a log; cleared
 * on result, 403 and expiry.
 */
export const RULETA_GRANT_KEY = "deriva.tgc.ruleta.grant";

export type RuletaOutcome = "legendary" | "rare" | "none";

export const PRIZES: Record<RuletaOutcome, { label: string; detail: string }> = {
  legendary: { label: "Pull legendario", detail: "Sobre grande" },
  rare: { label: "Pull raro", detail: "Sobre chico" },
  none: { label: "Sin premio", detail: "Esta vez no" }
};

/** Where and when a won pack is handed over (provisional, founder to confirm). */
export const RULETA_PICKUP = "en el carro de Deriva en Estación Mapocho";
export const RULETA_PICKUP_DEADLINE = "el mismo día, antes de las 20:00";

/** Spin window (Santiago), copy only — Go answers 410 outside it. */
export const RULETA_WINDOW_LABEL =
  "domingo 20 de diciembre, de 11:00 a 20:00";

/** Session-only memory of the last result, so the QR survives a reload. */
export const RULETA_RESULT_KEY = "deriva.tgc.ruleta.result";

/** Hard cap on completed spins for the day; Go enforces it. */
export const RULETA_SPIN_LIMIT = 150;
/** Packs per tier for the whole day (Sunday 20 Dec). */
export const RULETA_PACKS_PER_TIER = 5;

/** One line per rule, shown on the page and in the link email. */
export const RULETA_TERMS = [
  "Cada giro necesita una compra de hoy en Deriva, entre 11:00 y 20:00. Cada compra sirve para un solo giro.",
  "Un giro por correo. El correo y la compra se validan al instante y giras en esta misma pantalla.",
  "El domingo 20 de diciembre hay 150 giros en total y 5 pulls legendarios y 5 raros. Si se completan los 150 giros, se entregan los 10 premios; pueden acabarse antes.",
  "Las probabilidades cambian después de cada giro completado, según los premios y giros que quedan. Validar tu compra no reserva un premio ni un giro.",
  "Si cierras la página o se vence tu turno, ingresa otra vez el mismo correo y código: verás tu giro o tu resultado, sin una oportunidad nueva.",
  `Retira tu premio ${RULETA_PICKUP}, ${RULETA_PICKUP_DEADLINE}.`
] as const;

// — Request (email + purchase → grant) ————————————————————————————————

/** A turn to spin, handed back by Go right after the purchase validates. */
export type RuletaGrant = { token: string; expiresAt: string; replay: boolean };

export type RequestState =
  | { status: "idle" }
  | { status: "granted"; grant: RuletaGrant }
  | { status: "invalid" }
  /** The purchase code isn't letters, digits and hyphens (checked before Go). */
  | { status: "badcode" }
  /** Go 422: the purchase or email can't be used — unknown, outside today's
   *  hours, or already used with another pairing. Deliberately one state:
   *  the page never says which, so nothing can be probed. */
  | { status: "purchase" }
  | { status: "soldout" }
  | { status: "closed" }
  | { status: "throttled"; retryAfter: number }
  | { status: "unavailable"; retryAfter: number }
  | { status: "error" };

const TOKEN_RE = /^[A-Za-z0-9._~-]{8,512}$/;

/** Validates a 200 grant body; anything else is null (shown as an error). */
export function parseGrantBody(body: unknown): RuletaGrant | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const token = typeof b.token === "string" ? b.token.trim() : "";
  if (!TOKEN_RE.test(token)) return null;
  if (typeof b.expires_at !== "string" || Number.isNaN(Date.parse(b.expires_at))) return null;
  if (typeof b.replay !== "boolean") return null;
  return { token, expiresAt: b.expires_at, replay: b.replay };
}

export function isGrantExpired(grant: RuletaGrant, now: number = Date.now()): boolean {
  return Date.parse(grant.expiresAt) <= now;
}

/** Reads the tab's saved grant, only if it is well-formed and not expired. */
export function readSavedGrant(raw: string | null, now: number = Date.now()): RuletaGrant | null {
  if (!raw) return null;
  try {
    const g = parseGrantBody(JSON.parse(raw));
    return g && !isGrantExpired(g, now) ? g : null;
  } catch {
    return null;
  }
}

export function serializeGrant(g: RuletaGrant): string {
  return JSON.stringify({ token: g.token, expires_at: g.expiresAt, replay: g.replay });
}

/** Emails Go rejects outright: wildcard characters are never valid here. */
export function isAcceptableEmail(email: string): boolean {
  return !/[*?]/.test(email);
}

export function requestStateFromResponse(
  status: number,
  body: unknown,
  retryAfterHeader: string | null = null
): RequestState {
  switch (status) {
    case 200: {
      const grant = parseGrantBody(body);
      return grant ? { status: "granted", grant } : { status: "error" };
    }
    case 400:
      return { status: "invalid" };
    case 422:
      return { status: "purchase" };
    case 409:
      return { status: "soldout" };
    case 410:
      return { status: "closed" };
    case 429:
      return { status: "throttled", retryAfter: parseRetryAfter(retryAfterHeader, DEFAULT_RETRY_AFTER_S.throttled) };
    case 503:
      return { status: "unavailable", retryAfter: parseRetryAfter(retryAfterHeader, DEFAULT_RETRY_AFTER_S.unavailable) };
    default:
      return { status: "error" };
  }
}

/**
 * The SumUp receipt code or transaction UUID typed by the visitor, trimmed,
 * or null if it isn't 1–64 letters, digits and hyphens. Case is kept: Go
 * matches it against SumUp. Never logged or stored by the page.
 */
export function purchaseCodeFromInput(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim();
  return /^[A-Za-z0-9-]{1,64}$/.test(t) ? t : null;
}

// — Live status ————————————————————————————————————————————————————

export type RuletaStatus = {
  spinLimit: number;
  spinsLeft: number;
  legendaryLeft: number;
  rareLeft: number;
  /** Chances for the next spin, fractions 0..1. Null once nothing is left. */
  legendaryProbability: number | null;
  rareProbability: number | null;
  winProbability: number | null;
  /** No prize can be won any more (packs gone or spins used up). */
  soldOut: boolean;
};

export type StatusState =
  | { status: "loading" }
  | { status: "live"; data: RuletaStatus; at: number }
  | { status: "closed" }
  | { status: "unavailable" };

const count = (v: unknown, max: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null;
const fraction = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;

/**
 * Validates a 200 status body. Anything malformed is null (shown as
 * "unavailable", never as invented odds). Once sold out, or once the spins or
 * both tiers are gone, the chances are dropped: the page never shows odds for
 * a prize that can't be won.
 */
export function parseStatusBody(body: unknown): RuletaStatus | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const spinLimit = count(b.spin_limit, 100000);
  if (spinLimit === null || spinLimit === 0) return null;
  const spinsLeft = count(b.spins_left, spinLimit);
  const legendaryLeft = count(b.legendary_left, 1000);
  const rareLeft = count(b.rare_left, 1000);
  if (spinsLeft === null || legendaryLeft === null || rareLeft === null) return null;
  if (typeof b.sold_out !== "boolean") return null;
  const soldOut = b.sold_out || spinsLeft === 0 || legendaryLeft + rareLeft === 0;
  if (soldOut) {
    return {
      spinLimit, spinsLeft, legendaryLeft, rareLeft,
      legendaryProbability: null, rareProbability: null, winProbability: null, soldOut: true
    };
  }
  const legendaryProbability = fraction(b.legendary_probability);
  const rareProbability = fraction(b.rare_probability);
  const winProbability = fraction(b.win_probability);
  if (legendaryProbability === null || rareProbability === null || winProbability === null) return null;
  return {
    spinLimit, spinsLeft, legendaryLeft, rareLeft,
    // A tier with no packs left can't be won, whatever the number says.
    legendaryProbability: legendaryLeft === 0 ? 0 : legendaryProbability,
    rareProbability: rareLeft === 0 ? 0 : rareProbability,
    winProbability,
    soldOut: false
  };
}

export function statusStateFromResponse(status: number, body: unknown, now = Date.now()): StatusState {
  if (status === 200) {
    const data = parseStatusBody(body);
    return data ? { status: "live", data, at: now } : { status: "unavailable" };
  }
  if (status === 410) return { status: "closed" };
  return { status: "unavailable" };
}

/** Back to the wire shape, for the Next proxy to pass on a validated body. */
export function statusToWire(s: RuletaStatus) {
  return {
    spin_limit: s.spinLimit,
    spins_left: s.spinsLeft,
    legendary_left: s.legendaryLeft,
    rare_left: s.rareLeft,
    legendary_probability: s.legendaryProbability,
    rare_probability: s.rareProbability,
    win_probability: s.winProbability,
    sold_out: s.soldOut
  };
}

const pct1 = new Intl.NumberFormat("es-CL", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
const pct0 = new Intl.NumberFormat("es-CL", { style: "percent", maximumFractionDigits: 0 });

/** A 0..1 chance as Chilean percent (es-CL CLDR): "3,3%", "100%", "0%", "<0,1%". */
export function formatChance(p: number): string {
  if (p <= 0) return pct0.format(0);
  if (p >= 1) return pct0.format(1);
  if (p < 0.0005) return `<${pct1.format(0.001)}`;
  return pct1.format(p);
}

// — Spin ——————————————————————————————————————————————————————————

export type SpinResult = {
  outcome: RuletaOutcome;
  replay: boolean;
  shortCode?: string;
  qrPayloadUrl?: string;
  expiresAt?: string;
};

export type SpinState =
  | { status: "result"; result: SpinResult }
  | { status: "badlink" } // 400 / 403 — turn expired, malformed or not valid
  | { status: "soldout" }
  | { status: "closed" }
  | { status: "throttled"; retryAfter: number }
  | { status: "unavailable"; retryAfter: number }
  | { status: "error" };

const OUTCOMES: readonly RuletaOutcome[] = ["legendary", "rare", "none"];

/** Only an https link on our own domains may become a scannable QR. */
export function safeQrUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string" || raw.length > 512) return undefined;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return undefined;
    if (u.hostname !== "derivastudio.cl" && !u.hostname.endsWith(".derivastudio.cl")) return undefined;
    return u.toString();
  } catch {
    return undefined;
  }
}

/**
 * Validates a 200 body. Anything that is not exactly one of the three
 * outcomes is an error — never a win. A win without a code or QR to show
 * staff is also an error, so the page can't celebrate a prize nobody can
 * redeem.
 */
export function parseSpinBody(body: unknown): SpinResult | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const outcome = b.outcome;
  if (typeof outcome !== "string" || !OUTCOMES.includes(outcome as RuletaOutcome)) return null;
  const result: SpinResult = {
    outcome: outcome as RuletaOutcome,
    replay: b.replay === true
  };
  if (result.outcome === "none") return result;
  const shortCode = typeof b.short_code === "string" ? b.short_code.trim() : "";
  const qr = safeQrUrl(b.qr_payload_url);
  if (!shortCode && !qr) return null;
  if (shortCode) result.shortCode = shortCode.slice(0, 32);
  if (qr) result.qrPayloadUrl = qr;
  if (typeof b.expires_at === "string" && !Number.isNaN(Date.parse(b.expires_at))) {
    result.expiresAt = b.expires_at;
  }
  return result;
}

export function spinStateFromResponse(
  status: number,
  body: unknown,
  retryAfterHeader: string | null = null
): SpinState {
  switch (status) {
    case 200: {
      const result = parseSpinBody(body);
      return result ? { status: "result", result } : { status: "error" };
    }
    case 400:
    case 403:
    case 422:
      return { status: "badlink" };
    case 409:
      return { status: "soldout" };
    case 410:
      return { status: "closed" };
    case 429:
      return { status: "throttled", retryAfter: parseRetryAfter(retryAfterHeader, DEFAULT_RETRY_AFTER_S.throttled) };
    case 503:
      return { status: "unavailable", retryAfter: parseRetryAfter(retryAfterHeader, DEFAULT_RETRY_AFTER_S.unavailable) };
    default:
      return { status: "error" };
  }
}

// — Wheel geometry ——————————————————————————————————————————————————

/**
 * Wheel faces, clockwise from 12 o'clock, with their arc in degrees. The
 * prize slices are deliberately thin so the wheel never suggests equal odds
 * (real odds start at 5/150 each — 5 packs per tier over a hard cap of
 * 150 spins, about 3.3% / 3.3% / 93.3% — and move after every completed spin;
 * the backend decides and /api/ruleta/status shows the live numbers). Sums to 360.
 */
export const SEGMENTS: readonly { outcome: RuletaOutcome; deg: number }[] = [
  { outcome: "legendary", deg: 14 },
  { outcome: "none", deg: 76 },
  { outcome: "rare", deg: 14 },
  { outcome: "none", deg: 76 },
  { outcome: "legendary", deg: 14 },
  { outcome: "none", deg: 76 },
  { outcome: "rare", deg: 14 },
  { outcome: "none", deg: 76 }
];

/** Start angle (deg clockwise from top) of each slice. */
export const SEGMENT_STARTS: readonly number[] = SEGMENTS.reduce<number[]>(
  (acc, _s, i) => [...acc, i === 0 ? 0 : acc[i - 1] + SEGMENTS[i - 1].deg],
  []
);

/**
 * Final wheel rotation (deg, clockwise) that lands the fixed top pointer on
 * a slice of `outcome`. `pick` (0..1) chooses which matching slice and where
 * inside it, staying clear of the edges (25–75% of the arc) so a landing
 * never reads ambiguous. Always at least `turns` full turns past `from`.
 */
export function landingRotation(
  outcome: RuletaOutcome,
  from: number,
  pick: number,
  turns = 6
): number {
  const matches = SEGMENTS.map((s, i) => (s.outcome === outcome ? i : -1)).filter((i) => i >= 0);
  const p = Math.min(Math.max(pick, 0), 0.999999);
  const index = matches[Math.floor(p * matches.length)];
  const within = ((p * matches.length) % 1) * 0.5 + 0.25;
  const sliceAngle = SEGMENT_STARTS[index] + within * SEGMENTS[index].deg;
  const target = (360 - sliceAngle) % 360; // rotate that point under the pointer
  const base = from + turns * 360;
  const delta = (target - (base % 360) + 360) % 360;
  return base + delta;
}

/** Which outcome sits under the top pointer for a given rotation. */
export function outcomeAtRotation(rotation: number): RuletaOutcome {
  const angle = ((360 - (rotation % 360)) % 360 + 360) % 360;
  for (let i = SEGMENTS.length - 1; i >= 0; i--) {
    if (angle >= SEGMENT_STARTS[i]) return SEGMENTS[i].outcome;
  }
  return SEGMENTS[0].outcome;
}

/** Index of the slice under the top pointer for a given rotation. */
export function segmentAtRotation(rotation: number): number {
  const angle = ((360 - (rotation % 360)) % 360 + 360) % 360;
  for (let i = SEGMENTS.length - 1; i >= 0; i--) {
    if (angle >= SEGMENT_STARTS[i]) return i;
  }
  return 0;
}

/**
 * Peg positions on the rim (deg clockwise from top, wheel frame): one on
 * every slice boundary, and the long "sin premio" arcs split into equal
 * steps so the pointer clicks at a steady rhythm all the way round.
 */
export const PEG_ANGLES: readonly number[] = SEGMENTS.flatMap((s, i) => {
  const start = SEGMENT_STARTS[i];
  const steps = s.outcome === "none" ? 4 : 1;
  return Array.from({ length: steps }, (_v, k) => start + (s.deg * k) / steps);
});

// — Spin timeline ————————————————————————————————————————————————————

/**
 * One spin, as a pure function of elapsed time: a short pull-back (the hand
 * winding up), a long decelerating run that slightly overshoots, and a small
 * settle back onto `to`. The run always ends exactly on `to`, the rotation
 * `landingRotation` chose for the server's outcome.
 */
export type SpinPlan = {
  from: number;
  to: number;
  windupDeg: number;
  windupMs: number;
  runMs: number;
  overshootDeg: number;
  settleMs: number;
};

export function spinPlan(from: number, to: number, reduced = false): SpinPlan {
  if (reduced) {
    return { from, to, windupDeg: 0, windupMs: 0, runMs: 900, overshootDeg: 0, settleMs: 0 };
  }
  // Overshoot stays below a quarter of the thinnest slice, so the settle can
  // never cross into the neighbouring face.
  return { from, to, windupDeg: 7, windupMs: 280, runMs: 5600, overshootDeg: 0.9, settleMs: 420 };
}

export function spinDuration(plan: SpinPlan): number {
  return plan.windupMs + plan.runMs + plan.settleMs;
}

export function spinAngleAt(plan: SpinPlan, ms: number): number {
  const { from, to, windupDeg, windupMs, runMs, overshootDeg, settleMs } = plan;
  if (ms <= 0) return from;
  if (ms < windupMs) {
    const u = ms / windupMs;
    return from - windupDeg * (0.5 - 0.5 * Math.cos(Math.PI * u));
  }
  const runStart = from - windupDeg;
  const runEnd = to + overshootDeg;
  const t = ms - windupMs;
  if (t < runMs) {
    const u = t / runMs;
    // Quartic ease-out: the flick, then friction bleeding the speed away.
    return runStart + (runEnd - runStart) * (1 - (1 - u) ** 4);
  }
  const s = t - runMs;
  if (s < settleMs) {
    const u = s / settleMs;
    const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
    return runEnd - overshootDeg * e;
  }
  return to;
}

/** A won prize past its expires_at (pickup closes 20:00 the same day). */
export function isExpired(result: SpinResult, now: number = Date.now()): boolean {
  if (result.outcome === "none" || !result.expiresAt) return false;
  return Date.parse(result.expiresAt) <= now;
}

// — Session cache ————————————————————————————————————————————————————

/** YYYY-MM-DD in Santiago — one game per day, so the cache is per day. */
export function santiagoDay(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(d);
}

type CachedResult = { day: string; result: SpinResult };

export function serializeResult(result: SpinResult, now: Date = new Date()): string {
  return JSON.stringify({ day: santiagoDay(now), result } satisfies CachedResult);
}

/**
 * The cached result from this session, only if it is from today (Santiago)
 * and still parses as a valid result. Yesterday's prize never shows on
 * Sunday's game; a new grant clears the cache before this runs.
 */
export function readCachedResult(raw: string | null, now: Date = new Date()): SpinResult | null {
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Partial<CachedResult>;
    if (c.day !== santiagoDay(now) || !c.result) return null;
    const r = c.result;
    const parsed = parseSpinBody({
      outcome: r.outcome,
      replay: true,
      short_code: r.shortCode,
      qr_payload_url: r.qrPayloadUrl,
      expires_at: r.expiresAt
    });
    // An expired QR is never shown again after a reload.
    if (!parsed || isExpired(parsed, now.getTime())) return null;
    return parsed;
  } catch {
    return null;
  }
}
