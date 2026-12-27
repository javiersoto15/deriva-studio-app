import assert from "node:assert/strict";
import { afterEach, beforeEach, mock, test } from "node:test";

import { keepMemberQrFresh, type MemberQr, type MemberQrAnswer } from "../../src/companion/member-qr";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const TOKEN_LIFETIME = 5 * MINUTE;

// Real elapsed time. `clockError` is how wrong the phone's clock is, and
// `steadyLag` is how long performance.now() stood still while it was asleep.
let now = 0;
let clockError = 0;
let steadyLag = 0;
let online = true;
let respond: (signal: AbortSignal) => Promise<MemberQrAnswer>;
let requests: number[] = [];
let reports: unknown[] = [];
let shown: MemberQr | null = null;
let page: EventTarget & { visibilityState: string };
let stop: (() => void) | null = null;

const signedAt = new Map<string, number>();
const sign = (): MemberQrAnswer => {
  const token = `token-${requests.length}`;
  signedAt.set(token, now);
  return {
    data: { token, backup_code: "487219", expires_at: new Date(now + TOKEN_LIFETIME).toISOString() },
    response: { status: 200 }
  };
};
const ok = async () => sign();
const status = (code: number) => async (): Promise<MemberQrAnswer> => ({
  error: { error: `status ${code}` },
  response: { status: code }
});
const dropped = async (): Promise<MemberQrAnswer> => {
  throw new TypeError("Failed to fetch");
};

const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function start() {
  return keepMemberQrFresh({
    request: (signal) => {
      requests.push(now);
      return respond(signal);
    },
    show: (qr) => {
      shown = qr;
    },
    report: (error) => {
      reports.push(error);
    }
  });
}

// A code on screen must be one the till would accept.
function assertShownCodeIsValid() {
  if (!shown?.token || page.visibilityState !== "visible") return;
  const age = now - signedAt.get(shown.token)!;
  assert.ok(age < TOKEN_LIFETIME, `showing a code signed ${age / SECOND}s ago`);
}

async function pass(ms: number) {
  for (const end = now + ms; now < end; ) {
    now += SECOND;
    mock.timers.tick(SECOND);
    await settle();
    assertShownCodeIsValid();
  }
}

async function lockFor(ms: number) {
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  await settle();
  // Asleep: time passes, timers do not run, and performance.now() stands still.
  now += ms;
  steadyLag += ms;
  page.visibilityState = "visible";
  page.dispatchEvent(new Event("visibilitychange"));
  assertShownCodeIsValid();
  await settle();
}

function connection(up: boolean) {
  online = up;
  window.dispatchEvent(new Event(up ? "online" : "offline"));
}

beforeEach(() => {
  now = clockError = steadyLag = 0;
  online = true;
  respond = ok;
  requests = [];
  reports = [];
  shown = null;
  signedAt.clear();
  page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  mock.timers.enable({ apis: ["setInterval"] });
  mock.method(Date, "now", () => 1_800_000_000_000 + now + clockError);
  mock.method(performance, "now", () => now - steadyLag);
  Object.defineProperty(globalThis, "document", { value: page, configurable: true });
  Object.defineProperty(globalThis, "window", { value: new EventTarget(), configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: { get onLine() { return online; } },
    configurable: true
  });
});

afterEach(() => {
  stop?.();
  stop = null;
  mock.timers.reset();
  mock.restoreAll();
});

test("a 30-minute visit always shows a valid code, renewed every four minutes", async () => {
  stop = start();
  await settle();
  assert.equal(shown?.token, "token-1");
  for (let minute = 0; minute < 30; minute++) {
    await pass(MINUTE);
    assert.ok(shown?.token);
  }
  assert.deepEqual(requests.map((at) => at / MINUTE), [0, 4, 8, 12, 16, 20, 24, 28]);
  assert.deepEqual(reports, []);
});

test("the current code stays on screen while its replacement is on the way", async () => {
  stop = start();
  await settle();
  let answer!: () => void;
  respond = () => new Promise((resolve) => { answer = () => resolve(sign()); });
  await pass(4 * MINUTE + 5 * SECOND);
  assert.equal(shown?.token, "token-1");
  answer();
  await settle();
  assert.equal(shown?.token, "token-2");
  assert.equal(requests.length, 2);
});

test("the lifetime counts from the request, because the answer may arrive late", async () => {
  let answer!: () => void;
  respond = () => {
    const signed = sign();
    return new Promise((resolve) => { answer = () => resolve(signed); });
  };
  stop = start();
  await pass(12 * SECOND);
  answer();
  await settle();
  respond = dropped;
  await pass(5 * MINUTE - 13 * SECOND);
  assert.equal(shown?.token, null);
});

test("locked at minute 2 and unlocked at minute 10: the old code goes and a new one comes at once", async () => {
  stop = start();
  await pass(2 * MINUTE);
  let answer!: () => void;
  respond = () => new Promise((resolve) => { answer = () => resolve(sign()); });
  await lockFor(8 * MINUTE);
  assert.deepEqual(shown, { token: null, backupCode: "487219" });
  assert.deepEqual(requests, [0, 10 * MINUTE]);
  answer();
  await settle();
  assert.equal(shown?.token, "token-2");
});

test("a short lock keeps a code that is still fresh, without a request", async () => {
  stop = start();
  await pass(MINUTE);
  await lockFor(MINUTE);
  assert.equal(shown?.token, "token-1");
  assert.equal(requests.length, 1);
});

test("nothing is requested while the page is hidden", async () => {
  stop = start();
  await settle();
  page.visibilityState = "hidden";
  page.dispatchEvent(new Event("visibilitychange"));
  // Some browsers slow timers down in the background instead of pausing them.
  await pass(20 * MINUTE);
  connection(true);
  await settle();
  assert.equal(requests.length, 1);
});

test("a request cut short by locking the phone is dropped silently and repeated on unlock", async () => {
  respond = (signal) =>
    new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
  stop = start();
  await settle();
  respond = ok;
  await lockFor(MINUTE);
  assert.equal(shown?.token, "token-2");
  assert.deepEqual(reports, []);
});

test("offline across a renewal: no requests, no expired code, and a new one on reconnecting", async () => {
  stop = start();
  await pass(3 * MINUTE);
  connection(false);
  await pass(MINUTE + 30 * SECOND);
  assert.equal(shown?.token, "token-1");
  await pass(3 * MINUTE);
  assert.deepEqual(shown, { token: null, backupCode: "487219" });
  assert.equal(requests.length, 1);
  connection(true);
  await settle();
  assert.equal(shown?.token, "token-2");
  assert.deepEqual(reports, []);
});

for (const hours of [1, -1]) {
  test(`a phone clock that is ${hours} hour off changes nothing`, async () => {
    clockError = hours * 60 * MINUTE;
    stop = start();
    await pass(30 * MINUTE);
    assert.equal(requests.length, 8);
    assert.ok(shown?.token);
  });

  test(`a phone clock corrected by ${hours} hour during the visit never leaves an old code`, async () => {
    stop = start();
    await pass(2 * MINUTE);
    clockError = hours * 60 * MINUTE;
    await pass(28 * MINUTE);
    assert.ok(shown?.token);
    assert.ok(requests.length <= 9);
  });
}

test("a failed first request is retried with growing pauses, one message, then recovers", async () => {
  respond = dropped;
  stop = start();
  await settle();
  await pass(2 * MINUTE);
  assert.deepEqual(requests.map((at) => at / SECOND), [0, 2, 6, 14, 30, 60, 90, 120]);
  assert.equal(reports.length, 1);
  respond = ok;
  await pass(30 * SECOND);
  assert.ok(shown?.token);
  const sofar = requests.length;
  await pass(3 * MINUTE);
  assert.equal(requests.length, sofar);
});

test("a failed renewal says nothing while the code still works, then once when it runs out", async () => {
  stop = start();
  await settle();
  respond = status(503);
  await pass(4 * MINUTE + 45 * SECOND);
  assert.equal(shown?.token, "token-1");
  assert.deepEqual(reports, []);
  await pass(5 * MINUTE);
  assert.deepEqual(shown, { token: null, backupCode: "487219" });
  assert.deepEqual(reports, [{ error: "status 503" }]);
  respond = ok;
  await pass(30 * SECOND);
  assert.ok(shown?.token);
  respond = status(503);
  await pass(10 * MINUTE);
  assert.equal(reports.length, 2, "a later outage is announced again");
});

test("a request that never answers is given up and repeated", async () => {
  respond = () => new Promise(() => {});
  stop = start();
  await pass(10 * SECOND);
  assert.equal(requests.length, 1);
  respond = ok;
  await pass(15 * SECOND);
  assert.equal(shown?.token, "token-2");
});

test("a 401 goes to the app's error handler once and is not repeated", async () => {
  stop = start();
  await settle();
  respond = status(401);
  await pass(20 * MINUTE);
  await lockFor(MINUTE);
  connection(true);
  await settle();
  assert.equal(requests.length, 2);
  assert.deepEqual(reports, [{ error: "status 401" }]);
  assert.equal(shown?.token, null);
});

test("signing out clears the code, ignores a late answer and stops for good", async () => {
  stop = start();
  await settle();
  let answer!: () => void;
  let aborted = false;
  respond = (signal) => {
    signal.addEventListener("abort", () => { aborted = true; });
    return new Promise((resolve) => { answer = () => resolve(sign()); });
  };
  await pass(4 * MINUTE);
  stop();
  assert.equal(shown, null);
  assert.ok(aborted);
  answer();
  await settle();
  await pass(10 * MINUTE);
  await lockFor(MINUTE);
  connection(true);
  assert.equal(shown, null);
  assert.equal(requests.length, 2);
  assert.deepEqual(reports, []);
});

test("React's development double mount leaves one renewal running", async () => {
  start()();
  stop = start();
  await settle();
  assert.ok(shown?.token);
  await pass(9 * MINUTE);
  assert.deepEqual(requests.map((at) => at / MINUTE), [0, 0, 4, 8]);
  assert.deepEqual(reports, []);
});
