import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

import esbuild from "esbuild";

// Runs the real bundled worker against in-memory caches. Serwist's expiry
// database is stubbed out, so nothing expires here.
const EXPIRY_DB = `
  const store = { put: async () => {}, index: () => ({ openCursor: async () => null }) };
  export const openDB = async () => ({ put: async () => {}, get: async () => undefined,
    transaction: () => ({ store, done: Promise.resolve() }) });
  export const deleteDB = async () => {};`;
const ORIGIN = "https://app.example.cl";
const PRECACHE = `serwist-precache-v2-${ORIGIN}/`;
const FONT = "/brand/CrownAvenue-Regular.otf";
const key = (r: Request | string) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;

class FakeCache {
  entries = new Map<string, Response>();
  full = false;
  async match(r: Request | string, options?: { ignoreSearch?: boolean }) {
    const bare = (url: string) => (options?.ignoreSearch ? url.split("?")[0] : url);
    for (const [url, res] of this.entries) if (bare(url) === bare(key(r))) return res.clone();
  }
  async matchAll() {
    return [...this.entries.values()].map((res) => res.clone());
  }
  async put(r: Request | string, res: Response) {
    if (this.full) throw new DOMException("full", "QuotaExceededError");
    this.entries.set(key(r), res);
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
  async delete(r: Request | string) {
    return this.entries.delete(key(r));
  }
}

class FakeFetchEvent {}

const bundle = esbuild
  .build({
    entryPoints: [path.resolve("app/sw.ts")],
    bundle: true,
    write: false,
    format: "iife",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [
      {
        name: "stub-expiry-db",
        setup(build) {
          build.onResolve({ filter: /^idb$/ }, () => ({ path: "idb", namespace: "stub" }));
          build.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: EXPIRY_DB }));
        }
      }
    ]
  })
  .then((built) => built.outputFiles[0].text);

async function startWorker(network: (url: string) => Response | Promise<Response>) {
  const stores = new Map<string, FakeCache>();
  const cache = (name: string) => {
    if (!stores.has(name)) stores.set(name, new FakeCache());
    return stores.get(name)!;
  };
  const caches = {
    broken: false,
    async open(name: string) {
      if (caches.broken) throw new Error("storage unavailable");
      return cache(name);
    },
    async match(r: Request | string, { cacheName }: { cacheName: string }) {
      return (await caches.open(cacheName)).match(r);
    }
  };
  const requested: string[] = [];
  const listeners: Record<string, Array<(event: unknown) => void>> = {};
  const scope: Record<string, unknown> = {
    caches,
    fetch: async (r: Request | string) => {
      requested.push(new URL(key(r)).pathname);
      return network(new URL(key(r)).pathname);
    },
    addEventListener: (type: string, fn: (event: unknown) => void) => (listeners[type] ??= []).push(fn),
    skipWaiting: async () => undefined,
    clients: { claim: async () => undefined },
    registration: { scope: `${ORIGIN}/` },
    location: new URL(`${ORIGIN}/sw.js`),
    FetchEvent: FakeFetchEvent,
    Error, Request, Response, Headers, URL, DOMException, console, setTimeout, clearTimeout, performance
  };
  scope.self = scope;
  vm.runInNewContext(await bundle, scope);

  const dispatch = async (type: string, extra: object = {}) => {
    const pending: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    const event = Object.assign(new FakeFetchEvent(), {
      type,
      ...extra,
      waitUntil: (p: Promise<unknown>) => pending.push(p),
      respondWith: (p: Promise<Response>) => (response = p)
    });
    for (const fn of listeners[type] ?? []) fn(event);
    const results = async () => {
      let settled: PromiseSettledResult<unknown>[] = [];
      for (let seen = -1; seen !== pending.length; ) {
        seen = pending.length;
        settled = await Promise.allSettled(pending);
      }
      return settled;
    };
    return { response, results };
  };
  const lifecycle = async (type: "install" | "activate") => {
    for (const r of await (await dispatch(type)).results()) assert.equal(r.status, "fulfilled", type);
  };
  const load = async (pathname: string, destination: string) => {
    const request = new Request(ORIGIN + pathname);
    Object.defineProperty(request, "destination", { value: destination });
    const { response, results } = await dispatch("fetch", { request });
    if (!response) return undefined;
    const res = await response;
    await results();
    return res;
  };
  return { cache, caches, requested, lifecycle, load };
}

const offline = () => Promise.reject(new TypeError("offline"));
const CHUNK = "/_next/static/chunks/a~1.js";

// What a worker that precached every build file left behind.
function seedOldWorker(cache: (name: string) => FakeCache) {
  const files = cache(PRECACHE).entries;
  for (const file of [CHUNK, "/_next/static/chunks/a.css", "/_next/static/chunks/admin.js"]) {
    files.set(ORIGIN + file, new Response(`old ${file}`));
  }
  files.set(`${ORIGIN}${FONT}?__WB_REVISION__=abc`, new Response("font"));
  cache("html-documents").entries.set(
    `${ORIGIN}/codigo`,
    new Response(
      `<link rel="stylesheet" href="/_next/static/chunks/a.css"/><script src="${CHUNK}" async=""></script>` +
        `<script>self.__next_f.push([1,":HL[\\"/_next/static/media/8b"])</script>`
    )
  );
}

test("installing and activating downloads nothing, so a dropped connection cannot fail it", async () => {
  const worker = await startWorker(offline);
  await worker.lifecycle("install");
  await worker.lifecycle("activate");
  assert.deepEqual(worker.requested, []);
});

test("upgrading empties the old precache but keeps the files of cached pages, offline", async () => {
  const worker = await startWorker(offline);
  seedOldWorker(worker.cache);
  await worker.lifecycle("install");
  await worker.lifecycle("activate");

  assert.equal(worker.cache(PRECACHE).entries.size, 0);
  assert.equal(await (await worker.load("/codigo", "document"))?.text().then((t) => t.includes(CHUNK)), true);
  assert.equal(await (await worker.load(CHUNK, "script"))?.text(), `old ${CHUNK}`);
  assert.equal(await (await worker.load("/_next/static/chunks/a.css", "style"))?.text(), "old /_next/static/chunks/a.css");
  assert.equal(await (await worker.load(FONT, "font"))?.text(), "font");
  assert.deepEqual([...worker.cache("next-static").entries.keys()].filter((url) => url.includes("admin")), []);
});

test("a full disk does not block the update, and files it could not keep come from the network", async () => {
  const worker = await startWorker((url) => new Response(`network ${url}`));
  seedOldWorker(worker.cache);
  worker.cache("next-static").full = worker.cache("images").full = true;
  await worker.lifecycle("install");
  await worker.lifecycle("activate");
  worker.cache("next-static").full = false;
  assert.equal(await (await worker.load(CHUNK, "script"))?.text(), `network ${CHUNK}`);
});

test("files load from the network when cache storage is unavailable", async () => {
  const worker = await startWorker((url) => new Response(`network ${url}`));
  worker.caches.broken = true;
  await worker.lifecycle("install");
  assert.equal(await (await worker.load(CHUNK, "script"))?.text(), `network ${CHUNK}`);
});

test("a missing file is passed through and not cached, so the next load can recover", async () => {
  let status = 404;
  const worker = await startWorker(() => new Response("x", { status }));
  assert.equal((await worker.load(CHUNK, "script"))?.status, 404);
  status = 200;
  assert.equal((await worker.load(CHUNK, "script"))?.status, 200);
  assert.equal((await worker.load(CHUNK, "script"))?.status, 200);
  assert.equal(worker.requested.length, 2);
});

test("private, stock and OAuth responses are never stored", async () => {
  const worker = await startWorker(() => new Response("private"));
  for (const [url, destination] of [
    ["/api/me/balance", ""],
    ["/api/staff/x", ""],
    ["/api/admin/x", ""],
    ["/api/barra-stock", ""],
    ["/stock", "document"],
    ["/api/uber-eats/oauth/callback", "document"]
  ]) {
    assert.equal(await (await worker.load(url, destination))?.text(), "private", url);
  }
  for (const name of ["html-documents", "next-static", "images", PRECACHE]) {
    assert.equal(worker.cache(name).entries.size, 0, name);
  }
});
