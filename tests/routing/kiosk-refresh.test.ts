import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import * as React from "react";
import { renderToString } from "react-dom/server";

import { CrossfadeRotator } from "../../src/components/landing/CrossfadeRotator";
import {
  KIOSK_BOOT_RELOAD,
  KIOSK_PAGE,
  KIOSK_READY,
  PROBE_TIMEOUT_MS,
  REFRESH_JITTER_MS,
  REFRESH_MS,
  RETRY_JITTER_MS,
  RETRY_MS,
  probeKioskPage,
  startKioskRefresh
} from "../../src/lib/kiosk-refresh";

// This script runs tsx without the JSX runtime config, so JSX needs the global.
Object.assign(globalThis, { React });

const SHELL = `<html><head><meta name="${KIOSK_PAGE}"/><script src="/_next/static/a.js"></script></head><body>`;
const GOOD = `${SHELL}<div ${KIOSK_READY}="">plate</div></body></html>`;
const html = (body: string, status = 200) => async () => new Response(body, { status });
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function setup(t: TestContext, first: Fetch) {
  t.mock.method(Math, "random", () => 0); // no jitter: exact schedule
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const s = { fetch: first, probes: 0, refreshes: 0, inFlight: 0, maxInFlight: 0 };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    s.probes++;
    s.maxInFlight = Math.max(s.maxInFlight, ++s.inFlight);
    try {
      return await s.fetch(url, init);
    } finally {
      s.inFlight--;
    }
  });
  const stop = startKioskRefresh(
    (signal) => probeKioskPage("/abierto", signal),
    () => s.refreshes++
  );
  t.after(stop);
  const tick = async (ms: number) => {
    t.mock.timers.tick(ms);
    await flush();
  };
  return { s, stop, tick };
}

const offline: Fetch = async () => {
  throw new TypeError("Failed to fetch");
};
// Never answers; only the abort ends it.
const hang: Fetch = (_url, init) =>
  new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(new Error("aborted"))));

test("healthy: one probe and one refresh every 10 minutes", async (t) => {
  const { s, tick } = setup(t, html(GOOD));
  await tick(REFRESH_MS - 1);
  assert.equal(s.probes, 0);
  await tick(1);
  assert.deepEqual([s.probes, s.refreshes], [1, 1]);
  await tick(REFRESH_MS - 1);
  assert.equal(s.probes, 1);
  await tick(1);
  assert.deepEqual([s.probes, s.refreshes], [2, 2]);
});

const failures: Record<string, Fetch> = {
  offline,
  "5xx": html(GOOD, 502),
  "200 without the dynamic plate": html(`${SHELL}shell</body></html>`),
  "200 with the marker only in serialized props": html(`${SHELL}{\\"${KIOSK_READY}\\":\\"\\"}</body></html>`),
  "200 cut off before the end": html(`${SHELL}<div ${KIOSK_READY}="">pla`),
  "200 from something that is not this app": html("<html><body>Wi-Fi login</body></html>"),
  "redirected to another page": async () => Object.defineProperty(new Response(GOOD), "redirected", { value: true })
};
for (const [name, fail] of Object.entries(failures)) {
  test(`${name}: keeps the screen, retries every 30 s, refreshes once on recovery`, async (t) => {
    const { s, tick } = setup(t, fail);
    await tick(REFRESH_MS);
    await tick(RETRY_MS);
    await tick(RETRY_MS);
    assert.deepEqual([s.probes, s.refreshes], [3, 0]);
    s.fetch = html(GOOD);
    await tick(RETRY_MS);
    assert.deepEqual([s.probes, s.refreshes], [4, 1]);
    await tick(RETRY_MS);
    assert.equal(s.probes, 4, "back to the 10-minute rhythm");
    await tick(REFRESH_MS - RETRY_MS);
    assert.deepEqual([s.probes, s.refreshes], [5, 2]);
  });
}

test("hang: the probe is aborted after its timeout and never overlaps", async (t) => {
  const { s, tick } = setup(t, hang);
  await tick(REFRESH_MS);
  await tick(PROBE_TIMEOUT_MS - 1);
  assert.deepEqual([s.probes, s.inFlight], [1, 1]);
  await tick(1);
  assert.equal(s.inFlight, 0);
  await tick(RETRY_MS);
  assert.equal(s.probes, 2);
  for (let i = 0; i < 20; i++) await tick(10_000);
  assert.equal(s.maxInFlight, 1);
  assert.equal(s.refreshes, 0);
});

test("a body that never finishes also times out", async (t) => {
  const { s, tick } = setup(t, async (_url, init) => {
    const body = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(`<div ${KIOSK_READY}="">`));
        init.signal!.addEventListener("abort", () => c.error(new Error("aborted")));
      }
    });
    return new Response(body);
  });
  await tick(REFRESH_MS);
  await tick(PROBE_TIMEOUT_MS);
  s.fetch = html(GOOD);
  await tick(RETRY_MS);
  assert.deepEqual([s.probes, s.refreshes], [2, 1]);
});

test("a refresh that throws does not end the loop", async (t) => {
  t.mock.method(Math, "random", () => 0);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let calls = 0;
  t.after(
    startKioskRefresh(async () => true, () => {
      calls++;
      throw new Error("boom");
    })
  );
  for (let i = 0; i < 2; i++) {
    t.mock.timers.tick(REFRESH_MS);
    await flush();
  }
  assert.equal(calls, 2);
});

test("unmount while idle stops everything", async (t) => {
  const { s, stop, tick } = setup(t, html(GOOD));
  stop();
  await tick(REFRESH_MS * 3);
  assert.equal(s.probes, 0);
});

test("unmount mid-probe aborts it, with no refresh and no retry", async (t) => {
  const { s, stop, tick } = setup(t, hang);
  await tick(REFRESH_MS);
  assert.equal(s.inFlight, 1);
  stop();
  await flush();
  assert.equal(s.inFlight, 0);
  await tick(REFRESH_MS * 3);
  assert.deepEqual([s.probes, s.refreshes], [1, 0]);
});

test("the probe bypasses the HTTP cache with a full GET", async (t) => {
  let init: RequestInit | undefined;
  t.mock.method(globalThis, "fetch", async (_u: string, i: RequestInit) => ((init = i), new Response(GOOD)));
  assert.equal(await probeKioskPage("/sala", new AbortController().signal), true);
  assert.equal(init?.cache, "no-store");
  assert.equal(init?.method ?? "GET", "GET");
});

test("the TV rotator renders the marker the probe looks for", async (t) => {
  for (const n of [1, 2]) {
    const views = Array.from({ length: n }, (_, i) => ({ key: String(i), node: "plate" }));
    const markup = renderToString(React.createElement(CrossfadeRotator, { views }));
    t.mock.method(globalThis, "fetch", html(`${SHELL}${markup}</body></html>`));
    assert.equal(await probeKioskPage("/sala", new AbortController().signal), true);
  }
});

test("rollback: a page of this app that predates the probe contract still refreshes", async (t) => {
  t.mock.method(globalThis, "fetch", html(GOOD.replace(KIOSK_PAGE, "x").replace(KIOSK_READY, "x")));
  assert.equal(await probeKioskPage("/sala", new AbortController().signal), true);
});

test("a browser without AbortController keeps the plain 10-minute refresh", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const original = globalThis.AbortController;
  t.after(() => (globalThis.AbortController = original));
  // @ts-expect-error simulating an older engine
  delete globalThis.AbortController;
  let refreshes = 0;
  const stop = startKioskRefresh(async () => assert.fail("must not probe"), () => refreshes++);
  t.mock.timers.tick(REFRESH_MS * 3);
  assert.equal(refreshes, 3);
  stop();
  t.mock.timers.tick(REFRESH_MS * 3);
  assert.equal(refreshes, 3);
});

// Runs `count` TVs that all booted in the same second for `hours`, with the
// server down between two hours. Returns probe and refresh times per TV.
async function fleet(t: TestContext, count: number, hours: number, down: [number, number]) {
  const H = 3_600_000;
  const STEP = 1000;
  let now = 0;
  let live = 0;
  let maxLive = 0;
  const setT = globalThis.setTimeout;
  const clearT = globalThis.clearTimeout;
  const pending = new Map<number, { at: number; fn: () => void }>();
  let id = 0;
  t.mock.method(globalThis, "setTimeout", (fn: () => void, ms: number) => {
    pending.set(++id, { at: now + ms, fn });
    maxLive = Math.max(maxLive, ++live);
    return id;
  });
  t.mock.method(globalThis, "clearTimeout", (key: number) => {
    if (pending.delete(key)) live--;
  });
  const tvs = Array.from({ length: count }, () => ({ probes: [] as number[], refreshes: [] as number[] }));
  const stops = tvs.map((tv) =>
    startKioskRefresh(
      async () => {
        tv.probes.push(now);
        return now < down[0] * H || now >= down[1] * H;
      },
      () => tv.refreshes.push(now)
    )
  );
  for (now = 0; now <= hours * H; now += STEP) {
    for (const [key, p] of pending) {
      if (p.at > now) continue;
      pending.delete(key);
      live--;
      p.fn();
    }
    for (let i = 0; i < 4; i++) await Promise.resolve();
  }
  const left = live;
  stops.forEach((stop) => stop());
  const leaked = live;
  globalThis.setTimeout = setT;
  globalThis.clearTimeout = clearT;
  return { tvs, left, leaked, maxLive };
}

const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]);
const busiest = (xs: number[]) => {
  const seen = new Map<number, number>();
  for (const x of xs) seen.set(x, (seen.get(x) ?? 0) + 1);
  return Math.max(0, ...seen.values());
};

test("30 hours with a 12-hour outage: floors hold and one timer per TV", async (t) => {
  const { tvs, left, leaked, maxLive } = await fleet(t, 3, 30, [6, 18]);
  for (const tv of tvs) {
    assert.ok(Math.min(...gaps(tv.refreshes)) >= REFRESH_MS, "at least 10 minutes between refreshes");
    assert.ok(Math.min(...gaps(tv.probes)) >= RETRY_MS, "at least 30 s between probes");
    assert.equal(tv.refreshes.filter((x) => x >= 6 * 3_600_000 && x < 18 * 3_600_000).length, 0);
    const back = tv.refreshes.find((x) => x >= 18 * 3_600_000)! - 18 * 3_600_000;
    assert.ok(back <= RETRY_MS + RETRY_JITTER_MS + 1000, "back within one retry");
  }
  assert.equal(left, 3, "one waiting timer per TV");
  assert.ok(maxLive <= 6, "never more than a probe timeout beside it");
  assert.equal(leaked, 0, "stop leaves nothing behind");
});

test("20 TVs that booted together spread out, also when the server returns", async (t) => {
  const { tvs } = await fleet(t, 20, 4, [1, 3]);
  const after = tvs.map((tv) => tv.refreshes.find((x) => x >= 3 * 3_600_000)!);
  assert.ok(busiest(after) <= 6, `busiest second had ${busiest(after)} of 20`);
  assert.ok(Math.max(...after) - Math.min(...after) >= 10_000);
  assert.ok(REFRESH_JITTER_MS >= 30_000);
});

test("boot fallback: only while the client helper is not running, and only once the page answers", () => {
  let tick = () => {};
  let every = 0;
  let reloads = 0;
  let status = 200;
  const window: { __kioskAlive?: boolean; XMLHttpRequest?: unknown } = {};
  class Xhr {
    status = 0;
    timeout = 0;
    onload = () => {};
    open() {}
    send() {
      this.status = status;
      if (status) this.onload(); // 0: offline, no load event
    }
  }
  window.XMLHttpRequest = Xhr;
  new Function("window", "location", "setInterval", "XMLHttpRequest", KIOSK_BOOT_RELOAD)(
    window,
    { href: "/abierto", reload: () => reloads++ },
    (fn: () => void, ms: number) => ((tick = fn), (every = ms)),
    Xhr
  );
  assert.ok(every >= REFRESH_MS && every <= REFRESH_MS + REFRESH_JITTER_MS);
  const after = (want: number, why: string) => (tick(), assert.equal(reloads, want, why));
  after(1, "bundle never ran");
  status = 0;
  after(1, "offline: keep the screen");
  status = 502;
  after(1, "5xx: keep the screen");
  status = 200;
  window.__kioskAlive = true;
  after(1, "helper owns the schedule");
  window.__kioskAlive = false;
  after(2, "helper unmounted by an error screen");
  delete window.XMLHttpRequest;
  after(3, "no XHR: plain reload, as before");
});
