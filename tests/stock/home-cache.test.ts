import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import test from "node:test";

// Must come first: it exposes AsyncLocalStorage to the two modules below.
import "next/dist/server/node-environment-baseline";
import { NextRequest } from "next/server";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";

// `/` is prerendered with every cache tag its coffee strip reads. If a stock
// save expires one of those tags, the next visitor waits for a full rebuild.
// These tests run the real route handlers and the real cached reader inside
// Next's own request/cache scopes, and record the tags each one uses.

// Next aliases "server-only" at build time; outside a build it has no module.
const loader = Module as unknown as {
  _resolveFilename: (request: string, ...rest: unknown[]) => string;
};
const resolveFilename = loader._resolveFilename;
loader._resolveFilename = (request, ...rest) =>
  resolveFilename(
    request === "server-only" ? "next/dist/compiled/server-only/empty" : request,
    ...rest
  );
process.env.__NEXT_USE_CACHE = "true"; // what `cacheComponents: true` sets
process.env.INTERNAL_API_BASE_URL = "http://stock.test";

const HOURS = { stale: 300, revalidate: 3600, expire: 86400 };
const MINUTES = { stale: 300, revalidate: 60, expire: 3600 };

type CacheScope = {
  type: "cache";
  tags: string[] | null;
  explicitRevalidate?: number;
};

/** Runs the cached reader the home page imports and returns its cache metadata. */
async function readHomeStrip(status: number, sections: object[] = [{ id: "cafeteria" }]): Promise<{ scope: CacheScope; view: unknown }> {
  const homepage = readFileSync("app/(landing)/page.tsx", "utf8");
  const reader = homepage.match(/await (get\w*MenuView)\(/)?.[1];
  assert.ok(reader, "the home page no longer reads a menu view");
  const server = require("../../src/api/server") as Record<string, (opts: object) => Promise<unknown>>;

  globalThis.fetch = async () => Response.json({ sections }, { status });
  const scope: CacheScope = { type: "cache", tags: null };
  const work = { cacheLifeProfiles: { hours: HOURS, minutes: MINUTES } };
  const view = await workAsyncStorage.run(work as never, () =>
    workUnitAsyncStorage.run(scope as never, () => server[reader]({ locale: "es-CL" }))
  );
  return { scope, view };
}

type Revalidation = { tag: string; profile?: string | { expire?: number } };

const beanId = `bean_${"a".repeat(32)}`;
const saves = [
  { route: "raw-items", method: "POST", params: {} },
  { route: "items/[stockId]/adjustments", method: "POST", params: { stockId: "menu:latte" } },
  { route: "beans/[beanId]/adjustments", method: "POST", params: { beanId } },
  { route: "beans/[beanId]/menu-links", method: "PUT", params: { beanId } }
] as const;

/** Runs a save route against a stub backend and returns the tags it revalidated. */
async function save({ route, method, params }: (typeof saves)[number], status: number) {
  const handlers = require(`../../app/api/barra-stock/${route}/route`);
  globalThis.fetch = async () => Response.json({}, { status });
  const request = new NextRequest("http://localhost/api/barra-stock", {
    method,
    headers: { authorization: "Bearer test" },
    body: "{}"
  });
  const work: { incrementalCache: object; pendingRevalidatedTags?: Revalidation[] } = {
    incrementalCache: {}
  };
  const response: Response = await workAsyncStorage.run(work as never, () =>
    handlers[method](request, { params: Promise.resolve(params) })
  );
  assert.equal(response.status, status);
  return work.pendingRevalidatedTags ?? [];
}

for (const target of saves) {
  test(`${target.method} ${target.route} refreshes the home page without expiring it`, async () => {
    const homeTags = (await readHomeStrip(200)).scope.tags ?? [];
    const revalidated = await save(target, 200);

    // Every other reader of "menu" still gets the new stock on its next read.
    assert.deepEqual(
      revalidated.find(({ tag }) => tag === "menu")?.profile,
      { expire: 0 }
    );
    // "max" is the only profile that serves the old page while it rebuilds. An
    // `expire` in seconds would also expire a page rebuilt after the save.
    const home = revalidated.filter(({ tag }) => homeTags.includes(tag));
    assert.ok(home.length > 0, "a stock save never refreshes the home page");
    for (const { tag, profile } of home) {
      assert.equal(profile, "max", `a stock save expires the home page through "${tag}"`);
    }
  });

  test(`${target.method} ${target.route} revalidates nothing when the save fails`, async () => {
    assert.deepEqual(await save(target, 409), []);
  });
}

test("a failed or empty menu read is retried within a minute, not kept for an hour", async () => {
  const good = await readHomeStrip(200);
  assert.ok(good.view);
  assert.equal(good.scope.explicitRevalidate, HOURS.revalidate);

  const failed = await readHomeStrip(500);
  assert.equal(failed.view, null);
  assert.equal(failed.scope.explicitRevalidate, MINUTES.revalidate);

  const empty = await readHomeStrip(200, []);
  assert.equal(empty.scope.explicitRevalidate, MINUTES.revalidate);
});
