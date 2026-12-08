import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET, POST, PUT } from "../../app/api/kitchen-purchasing/[...path]/route";
import { resolvePurchasingRoute } from "../../src/server/kitchen-purchasing-proxy";
import { isStockNetworkOnlyRequest } from "../../src/sw/routing";
import { buildCsp } from "../../middleware";

const params = (...path: string[]) => ({ params: Promise.resolve({ path }) });
const UUID = "2952504b-2ac2-407a-9050-d169816ab16c";

async function withFetch<T>(impl: typeof fetch, run: () => Promise<T>): Promise<T> {
  const old = globalThis.fetch;
  globalThis.fetch = impl;
  try {
    return await run();
  } finally {
    globalThis.fetch = old;
  }
}

test("allow-list maps each browser route to exactly one backend route", () => {
  assert.equal(resolvePurchasingRoute("GET", ["invoices", "abc_1"])?.backendPath, "/admin/kitchen-invoices/abc_1");
  assert.equal(resolvePurchasingRoute("POST", ["invoices", "abc", "approve"])?.backendPath, "/admin/kitchen-invoices/abc/approve");
  assert.equal(resolvePurchasingRoute("PUT", ["sales-imports", UUID, "review"])?.backendPath, `/admin/kitchen-sales-imports/${UUID}/review`);
  assert.equal(resolvePurchasingRoute("GET", ["catalog", "menu"])?.backendPath, "/admin/menu");
  for (const [m, s] of [
    ["GET", ["invoices", "..", "source"]],
    ["GET", ["sales-imports", "not-a-uuid"]],
    ["DELETE", ["invoices", "abc"]],
    ["PATCH", ["settings", "x"]],
    ["GET", ["catalog", "stock-adjust"]],
    ["POST", ["invoices", "abc", "approve", "extra"]],
  ] as const)
    assert.equal(resolvePurchasingRoute(m, [...s]), null, `${m} ${s.join("/")}`);
});

test("bearer required, unknown routes 404, everything no-store", async () => {
  const r = await GET(new NextRequest("http://localhost/api/kitchen-purchasing/settings"), params("settings"));
  assert.equal(r.status, 401);
  assert.match(r.headers.get("cache-control") ?? "", /no-store/);
  const u = await GET(new NextRequest("http://localhost/x", { headers: { authorization: "Bearer t" } }), params("admin", "users"));
  assert.equal(u.status, 404);
});

test("only allow-listed query keys are forwarded; disposition passes through for the source", async () => {
  let url = "";
  const r = await withFetch(
    async (u) => {
      url = String(u);
      return new Response("%PDF", { headers: { "content-type": "application/pdf", "content-disposition": "inline; filename=f.pdf", "set-cookie": "x=1" } });
    },
    () => GET(new NextRequest("http://localhost/x?disposition=inline&token=leak", { headers: { authorization: "Bearer t" } }), params("invoices", "inv1", "source")),
  );
  assert.ok(url.endsWith("/admin/kitchen-invoices/inv1/source?disposition=inline"), url);
  assert.equal(r.headers.get("content-disposition"), "inline; filename=f.pdf");
  assert.equal(r.headers.get("set-cookie"), null);
});

test("upload limits and invoice content types are enforced before the backend", async () => {
  const big = new Uint8Array(4 * 1024 * 1024 + 1);
  const tooBig = await POST(new NextRequest("http://localhost/x", { method: "POST", headers: { authorization: "Bearer t", "content-type": "text/csv" }, body: big }), params("sales-imports"));
  assert.equal(tooBig.status, 413);
  assert.equal((await tooBig.json()).code, "upload_too_large");
  const png = await POST(new NextRequest("http://localhost/x", { method: "POST", headers: { authorization: "Bearer t", "content-type": "image/png" }, body: "x" }), params("invoices"));
  assert.equal(png.status, 415);
});

test("backend conflicts, Retry-After and bodies pass through; network loss becomes 502", async () => {
  let sent = "";
  const r = await withFetch(
    async (_u, init) => {
      sent = String(new TextDecoder().decode(init?.body as ArrayBuffer));
      assert.equal(new Headers(init?.headers).get("authorization"), "Bearer caller");
      return Response.json({ code: "revision_conflict" }, { status: 409, headers: { "retry-after": "3" } });
    },
    () => PUT(new NextRequest("http://localhost/x", { method: "PUT", headers: { authorization: "Bearer caller", "content-type": "application/json" }, body: '{"expected_revision":1}' }), params("sales-imports", UUID, "review")),
  );
  assert.equal(r.status, 409);
  assert.equal(r.headers.get("retry-after"), "3");
  assert.equal(sent, '{"expected_revision":1}');
  const down = await withFetch(
    async () => {
      throw new TypeError("fetch failed");
    },
    () => GET(new NextRequest("http://localhost/x", { headers: { authorization: "Bearer t" } }), params("settings")),
  );
  assert.equal(down.status, 502);
  assert.equal((await down.json()).code, "purchasing_backend_unavailable");
});

test("purchasing pages and API bypass the service worker; CSP allows blob: frames for the PDF preview", () => {
  for (const p of ["/compras-cocina", "/admin/compras-cocina", "/api/kitchen-purchasing/invoices"])
    assert.equal(isStockNetworkOnlyRequest(p, "GET", p.startsWith("/api") ? "" : "document"), true, p);
  assert.match(buildCsp("nonce"), /frame-src 'self' blob:/);
});

test("costos de carta routes are read-only and allow-list their query", () => {
  const menu = resolvePurchasingRoute("GET", ["costs", "menu"]);
  assert.equal(menu?.backendPath, "/admin/kitchen-costs/menu");
  assert.deepEqual(menu?.query, ["service_date", "as_of"]);
  const tl = resolvePurchasingRoute("GET", ["costs", "menu-items", "lomo_saltado", "timeline"]);
  assert.equal(tl?.backendPath, "/admin/kitchen-costs/menu-items/lomo_saltado/timeline");
  assert.deepEqual(tl?.query, ["from", "to", "basis"]);
  assert.equal(resolvePurchasingRoute("GET", ["costs", "recipes", "r1", "timeline"])?.backendPath, "/admin/kitchen-costs/recipes/r1/timeline");
  for (const [m, s] of [
    ["POST", ["costs", "menu"]],
    ["GET", ["costs"]],
    ["GET", ["costs", "menu-items", "../x", "timeline"]],
    ["GET", ["costs", "menu-items", "x"]],
    ["GET", ["costs", "suppliers", "x", "timeline"]],
  ] as const)
    assert.equal(resolvePurchasingRoute(m, [...s]), null, `${m} ${s.join("/")}`);
});
