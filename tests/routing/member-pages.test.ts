import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { DOCUMENTS_CACHE, answerMemberPage, isMemberPageRequest } from "../../src/sw/member-pages";

const ORIGIN = "https://app.example.test";
const url = (r: Request | string) => new URL(typeof r === "string" ? r : r.url, ORIGIN).href;
const stores = new Map<string, Map<string, Response>>();
const store = (name: string) => stores.get(name) ?? stores.set(name, new Map()).get(name)!;
let broken = false;
Object.assign(globalThis, {
  Request: class extends Request {
    constructor(input: string | Request, init?: RequestInit) {
      super(typeof input === "string" ? url(input) : input, init);
    }
  },
  caches: {
    open: async (name: string) => {
      if (broken) throw new Error("storage unavailable");
      return { match: async (r: Request) => store(name).get(url(r))?.clone() };
    },
    match: async (r: string) => [...stores.values()].map((s) => s.get(url(r))).find(Boolean)?.clone()
  }
});

const DAY = 24 * 60 * 60_000;
const html = (build: string) =>
  `<link rel="stylesheet" href="/_next/static/chunks/${build}.css"/><script src="/_next/static/chunks/${build}~1.js" async=""></script>` +
  `<script>self.__next_f.push([1,":HL[\\"/_next/static/media/${build}.woff2\\"]"])</script>`;
const filesOf = (build: string) => [`chunks/${build}.css`, `chunks/${build}~1.js`, `media/${build}.woff2`].map((f) => `/_next/static/${f}`);
const page = (build: string, savedAt = Date.now(), init: ResponseInit = {}) =>
  new Response(html(build), { ...init, headers: { date: new Date(savedAt).toUTCString() } });
const keepFiles = (build: string) => {
  for (const file of filesOf(build)) store("next-static").set(url(file), new Response("x"));
};

beforeEach(() => {
  stores.clear();
  broken = false;
});

// Opens a page against a network that serves `live`, or is down when null.
async function open(path: string, live: string | null) {
  const loaded: string[] = [];
  const background: Promise<unknown>[] = [];
  const request = new Request(path);
  const navigation = { waitUntil: (p: Promise<unknown>) => background.push(p) } as unknown as ExtendableEvent;
  let answered = false;
  const answer = answerMemberPage(
    request,
    navigation,
    {
      handle: async ({ event }) => {
        await new Promise((resolve) => setImmediate(resolve));
        if (live === null) throw new TypeError("offline");
        // The strategy answers with the browser's own early request for the page.
        // Safari drops that request once the page has been answered.
        if (event === navigation && answered) throw new TypeError("early request dropped");
        store(DOCUMENTS_CACHE).set(url(request), page(live));
        return page(live);
      }
    },
    async (file, event) => {
      assert.notEqual(event, navigation, "the page's early request would answer for the file");
      loaded.push(new URL(file.url).pathname);
      store("next-static").set(url(file), new Response("x"));
      return new Response("x");
    }
  );
  const text = await answer.then((response) => ((answered = true), response.text()), () => "failed");
  await Promise.all(background);
  return { build: ["old", "new"].find((build) => text === html(build)) ?? text, loaded };
}

test("a complete copy answers at once, offline too", async () => {
  store(DOCUMENTS_CACHE).set(url("/codigo"), page("old"));
  keepFiles("old");
  assert.equal((await open("/codigo", null)).build, "old");
});

test("after a deploy the old page opens once more, whole, and the new one is ready next time", async () => {
  store(DOCUMENTS_CACHE).set(url("/codigo"), page("old"));
  keepFiles("old");
  const first = await open("/codigo", "new");
  assert.equal(first.build, "old");
  assert.deepEqual(first.loaded, filesOf("new"));
  const second = await open("/codigo", null);
  assert.equal(second.build, "new");
  assert.deepEqual((await open("/codigo", "new")).loaded, [], "nothing to download again");
  // The same holds for a rollback.
  assert.equal((await open("/codigo", "old")).build, "new");
  assert.equal((await open("/codigo", null)).build, "old");
});

for (const missing of filesOf("old")) {
  test(`a copy whose ${missing} is gone is never used`, async () => {
    store(DOCUMENTS_CACHE).set(url("/codigo"), page("old"));
    keepFiles("old");
    store("next-static").delete(url(missing));
    assert.equal((await open("/codigo", "new")).build, "new");
  });
}

test("a copy that is too old, undated, from the future or not a page is not used", async () => {
  keepFiles("old");
  const undated = new Response(html("old"));
  const copies = [page("old", Date.now() - 7 * DAY), page("old", Date.now() + DAY), undated, page("old", Date.now(), { status: 404 }), new Response("no files", { headers: { date: new Date().toUTCString() } })];
  for (const copy of copies) {
    store(DOCUMENTS_CACHE).set(url("/codigo"), copy);
    assert.equal((await open("/codigo", "new")).build, "new");
  }
});

test("/hoy has today's date in it, so only today's copy is used", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-25T03:30:00Z") }); // 00:30 in Santiago
  keepFiles("old");
  for (const [path, savedAt, expected] of [
    ["/hoy", "2026-12-25T02:59:00Z", "new"],
    ["/hoy", "2026-12-25T03:01:00Z", "old"],
    ["/codigo", "2026-12-24T12:00:00Z", "old"]
  ]) {
    store(DOCUMENTS_CACHE).set(url(path), page("old", Date.parse(savedAt)));
    assert.equal((await open(path, "new")).build, expected, `${path} ${savedAt}`);
  }
});

test("without a copy, or with cache storage broken, the network answers as before", async () => {
  assert.equal((await open("/codigo", "new")).build, "new");
  broken = true;
  assert.equal((await open("/codigo", "new")).build, "new");
  assert.equal((await open("/codigo", null)).build, "failed");
});

test("only plain opens of the four member pages take this route", () => {
  const takes = (path: string, { destination = "document", cache = "default" } = {}) =>
    isMemberPageRequest(new URL(path, ORIGIN), { destination, cache } as Request);
  for (const path of ["/inicio", "/hoy", "/codigo", "/cartera"]) assert.equal(takes(path), true, path);
  for (const path of ["/canjear/r1", "/carta", "/estudio", "/stock", "/codigo/x", "/inicio?ct=1", "/me/balance"]) {
    assert.equal(takes(path), false, path);
  }
  assert.equal(takes("/codigo", { destination: "" }), false);
  for (const cache of ["reload", "no-cache", "no-store"]) assert.equal(takes("/codigo", { cache }), false, cache);
});
