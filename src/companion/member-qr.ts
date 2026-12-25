import type { MemberQRTokenResponse } from "../api/hooks";

// The API signs a member code for five minutes, cut to whole seconds. We count
// from the moment we asked instead of reading `expires_at`: a phone's clock can
// be wrong, and the API does not let the browser read its own clock (the Date
// header). If the API ever shortens the lifetime, shorten these too.
const RENEW_AFTER_MS = 4 * 60_000;
const EXPIRES_AFTER_MS = 5 * 60_000 - 5_000;
const REQUEST_TIMEOUT_MS = 20_000;
const FIRST_RETRY_MS = 2_000;
const MAX_RETRY_MS = 30_000;

// `token` is null once the signed code has run out and no new one has arrived.
// The backup code never expires.
export type MemberQr = { token: string | null; backupCode: string };

export type MemberQrAnswer = {
  data?: MemberQRTokenResponse;
  error?: unknown;
  response: { status: number };
};

type Moment = { wall: number; steady: number };

const moment = (): Moment => ({ wall: Date.now(), steady: performance.now() });

// The wall clock can be moved back; the steady one stops on some phones while
// they sleep. The larger answer is never too young.
const elapsedSince = (start: Moment) =>
  Math.max(Date.now() - start.wall, performance.now() - start.steady);

/**
 * Keeps a valid member code on screen until the returned function is called.
 * Works only while the page is visible, and catches up when the phone is
 * unlocked or the connection returns. `report` receives at most one failure per
 * outage, and only when there is no valid code to show.
 */
export function keepMemberQrFresh({
  request,
  show,
  report
}: {
  request: (signal: AbortSignal) => Promise<MemberQrAnswer>;
  show: (qr: MemberQr | null) => void;
  report: (error: unknown) => void;
}): () => void {
  let qr: MemberQr | null = null;
  let requestedAt: Moment | null = null;
  let pending: { controller: AbortController; startedAt: Moment } | null = null;
  let failures = 0;
  let failedAt: Moment | null = null;
  let reported = false;
  let refused = false;

  function cancelPending() {
    pending?.controller.abort();
    pending = null;
  }

  async function renew() {
    const attempt = { controller: new AbortController(), startedAt: moment() };
    pending = attempt;
    let answer: Partial<MemberQrAnswer>;
    try {
      answer = await request(attempt.controller.signal);
    } catch (error) {
      answer = { error };
    }
    if (pending !== attempt) return;
    pending = null;

    if (answer.data) {
      qr = { token: answer.data.token, backupCode: answer.data.backup_code };
      requestedAt = attempt.startedAt;
      failures = 0;
      failedAt = null;
      reported = false;
      show(qr);
      return;
    }
    // Asking again cannot fix a 4xx such as 401, except a timeout or a rate limit.
    const status = answer.response?.status ?? 0;
    refused = status >= 400 && status < 500 && status !== 408 && status !== 429;
    fail(answer.error);
  }

  function fail(error: unknown) {
    failures += 1;
    failedAt = moment();
    if (refused || (!qr?.token && !reported)) {
      reported = true;
      report(error);
    }
  }

  function check() {
    if (document.visibilityState !== "visible") return;
    if (qr?.token && requestedAt && elapsedSince(requestedAt) >= EXPIRES_AFTER_MS) {
      qr = { ...qr, token: null };
      show(qr);
    }
    if (pending && elapsedSince(pending.startedAt) >= REQUEST_TIMEOUT_MS) {
      cancelPending();
      fail(new Error("Member code request timed out"));
    }
    if (pending || refused || !navigator.onLine) return;
    if (requestedAt && elapsedSince(requestedAt) < RENEW_AFTER_MS) return;
    const pause = Math.min(FIRST_RETRY_MS * 2 ** (failures - 1), MAX_RETRY_MS);
    if (failedAt && elapsedSince(failedAt) < pause) return;
    void renew();
  }

  // Locking the phone or changing networks can leave a request hanging, so
  // start over instead of waiting for it.
  function restart() {
    cancelPending();
    failures = 0;
    failedAt = null;
    check();
  }

  // One check a second rather than one long timer: phones pause timers, and a
  // long one would come back late by as much as the pause.
  const timer = setInterval(check, 1_000);
  document.addEventListener("visibilitychange", restart);
  window.addEventListener("online", restart);
  check();

  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", restart);
    window.removeEventListener("online", restart);
    cancelPending();
    show(null);
  };
}
