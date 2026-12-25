import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import * as React from "react";
import { renderToString } from "react-dom/server";

import { CrossfadeRotator } from "../../src/components/landing/CrossfadeRotator";
import {
  KIOSK_BOOT_RELOAD,
  KIOSK_READY,
  PROBE_TIMEOUT_MS,
  REFRESH_MS,
  RETRY_MS,
  probeKioskPage,
  startKioskRefresh
} from "../../src/lib/kiosk-refresh";

// This script runs tsx without the JSX runtime config, so JSX needs the global.
Object.assign(globalThis, { React });

const GOOD = `<html><body><div ${KIOSK_READY}="">plate</div></body></html>`;
const html = (body: string, status = 200) => async () => new Response(body, { status });
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
};

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

function setup(t: TestContext, first: Fetch) {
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
  "200 without the dynamic plate": html("<html><body>shell</body></html>"),
  "200 with the marker only in serialized props": html(`<html>{\\"${KIOSK_READY}\\":\\"\\"}</body></html>`),
  "200 cut off before the end": html(`<html><div ${KIOSK_READY}="">pla`)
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
    t.mock.method(globalThis, "fetch", html(`<html><body>${markup}</body></html>`));
    assert.equal(await probeKioskPage("/sala", new AbortController().signal), true);
  }
});

test("boot fallback reloads only while the client helper is not running", () => {
  let tick = () => {};
  let every = 0;
  let reloads = 0;
  const window: { __kioskAlive?: boolean } = {};
  new Function("window", "location", "setInterval", KIOSK_BOOT_RELOAD)(
    window,
    { reload: () => reloads++ },
    (fn: () => void, ms: number) => ((tick = fn), (every = ms))
  );
  assert.equal(every, REFRESH_MS);
  tick();
  assert.equal(reloads, 1, "bundle never ran");
  window.__kioskAlive = true;
  tick();
  assert.equal(reloads, 1, "helper owns the schedule");
  window.__kioskAlive = false;
  tick();
  assert.equal(reloads, 2, "helper unmounted by an error screen");
});
