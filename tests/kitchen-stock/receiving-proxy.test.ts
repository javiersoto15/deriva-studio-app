import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET as listReceipts, POST as createReceipt } from "../../app/api/kitchen-stock/receipts/route";
import { GET as readReceipt } from "../../app/api/kitchen-stock/receipts/[receiptId]/route";
import { GET as candidates } from "../../app/api/kitchen-stock/items/[itemId]/receipt-candidates/route";
import { isStockNetworkOnlyRequest } from "../../src/sw/routing";

const ID = "6f1e4c1a-2b3c-4d5e-8f90-1234567890ab";
const bearer = { authorization: "Bearer caller" };

async function capture(run: () => Promise<Response> | Response, reply: Response = Response.json({ ok: true })) {
  const old = globalThis.fetch;
  const seen: { url: string; method?: string; body?: string; auth?: string | null }[] = [];
  globalThis.fetch = async (u, i) => {
    seen.push({ url: String(u), method: i?.method, body: i?.body ? String(i.body) : undefined, auth: new Headers(i?.headers).get("authorization") });
    return reply;
  };
  try {
    return { res: await run(), seen };
  } finally {
    globalThis.fetch = old;
  }
}

test("receipts list requires a bearer, forwards only before/limit, rejects bad cursors", async () => {
  const unauth = await listReceipts(new NextRequest("http://localhost/api/kitchen-stock/receipts"));
  assert.equal(unauth.status, 401);
  assert.match(unauth.headers.get("cache-control") ?? "", /no-store/);
  const { res, seen } = await capture(() =>
    listReceipts(new NextRequest(`http://localhost/api/kitchen-stock/receipts?limit=50&before=${ID}&x=1`, { headers: bearer })),
  );
  assert.equal(res.status, 200);
  assert.ok(seen[0].url.endsWith(`/admin/kitchen-stock/receipts?before=${ID}&limit=50`), seen[0].url);
  assert.equal(seen[0].auth, "Bearer caller");
  const bad = await listReceipts(new NextRequest("http://localhost/api/kitchen-stock/receipts?before=../x", { headers: bearer }));
  assert.equal(bad.status, 400);
});

test("receipt confirmation forwards the exact body and preserves conflicts", async () => {
  const body = '{"request_id":"r1","supplier_name":"X","received_at":"2026-12-14T12:40:00Z","lines":[]}';
  const { res, seen } = await capture(
    () => createReceipt(new NextRequest("http://localhost/api/kitchen-stock/receipts", { method: "POST", headers: bearer, body })),
    Response.json({ code: "receipt_count_overlap", line_number: 1 }, { status: 409 }),
  );
  assert.equal(res.status, 409);
  assert.equal(seen[0].method, "POST");
  assert.equal(seen[0].body, body);
  assert.ok(seen[0].url.endsWith("/admin/kitchen-stock/receipts"));
  const empty = await createReceipt(new NextRequest("http://localhost/api/kitchen-stock/receipts", { method: "POST", headers: bearer, body: " " }));
  assert.equal(empty.status, 400);
});

test("single receipt only accepts a UUID", async () => {
  const bad = await readReceipt(new NextRequest("http://localhost", { headers: bearer }), { params: Promise.resolve({ receiptId: "../../menu" }) });
  assert.equal(bad.status, 400);
  const { seen } = await capture(() =>
    readReceipt(new NextRequest("http://localhost", { headers: bearer }), { params: Promise.resolve({ receiptId: ID }) }),
  );
  assert.ok(seen[0].url.endsWith(`/admin/kitchen-stock/receipts/${ID}`));
});

test("receipt candidates validate inputs and hit the kitchen-role endpoint", async () => {
  const ctx = { params: Promise.resolve({ itemId: "kitchen_tomate" }) };
  const bad = await candidates(new NextRequest("http://localhost/x?quantity=1e3", { headers: bearer }), ctx);
  assert.equal(bad.status, 400);
  const badDate = await candidates(new NextRequest("http://localhost/x?received_at=yesterday", { headers: bearer }), {
    params: Promise.resolve({ itemId: "kitchen_tomate" }),
  });
  assert.equal(badDate.status, 400);
  const { seen } = await capture(() =>
    candidates(new NextRequest("http://localhost/x?received_at=2026-12-14T03:00:00.000Z&quantity=5&limit=100&evil=1", { headers: bearer }), {
      params: Promise.resolve({ itemId: "kitchen_tomate" }),
    }),
  );
  assert.ok(
    seen[0].url.endsWith("/admin/kitchen-stock/items/kitchen_tomate/receipt-candidates?received_at=2026-12-14T03%3A00%3A00.000Z&quantity=5&limit=100"),
    seen[0].url,
  );
  const invalidItem = await candidates(new NextRequest("http://localhost/x", { headers: bearer }), { params: Promise.resolve({ itemId: "a/b" }) });
  assert.equal(invalidItem.status, 400);
});

test("receiving API bypasses the service worker cache", () => {
  for (const p of ["/api/kitchen-stock/receipts", `/api/kitchen-stock/receipts/${ID}`, "/api/kitchen-stock/items/a/receipt-candidates"])
    assert.equal(isStockNetworkOnlyRequest(p, "GET", ""), true, p);
});
