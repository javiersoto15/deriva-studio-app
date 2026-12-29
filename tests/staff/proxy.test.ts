import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET, POST } from "../../app/api/staff/attendance/route";
import nextConfig from "../../next.config";
import { isStockNetworkOnlyRequest } from "../../src/sw/routing";

const URL_ = "http://localhost/api/staff/attendance";

test("attendance requires the caller's bearer and is never cached", async () => {
  const response = await GET(new NextRequest(URL_));
  assert.equal(response.status, 401);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
});

test("a punch is forwarded unchanged with the caller's identity", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json({ message: "stale" }, { status: 409 });
  };
  const body = '{"action":"clock_out","request_id":"same","expected_revision":3}';
  try {
    const response = await POST(new NextRequest(URL_, { method: "POST", headers: { authorization: "Bearer ana" }, body }));
    assert.equal(response.status, 409);
    assert.ok(calls[0].url.endsWith("/staff/attendance"));
    assert.equal(calls[0].init?.body, body);
    assert.equal(new Headers(calls[0].init?.headers).get("authorization"), "Bearer ana");
    const empty = await POST(new NextRequest(URL_, { method: "POST", headers: { authorization: "Bearer ana" } }));
    assert.equal(empty.status, 400);
    assert.equal(calls.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test("only the staff dashboard may ask for location, and its page is never cached", async () => {
  const rules = (await nextConfig.headers?.()) ?? [];
  const allowing = rules.filter((rule) =>
    rule.headers.some(({ key, value }) => key === "Permissions-Policy" && value.includes("geolocation=(self)"))
  );
  assert.deepEqual(allowing.map((rule) => rule.source), ["/staff"]);
  const hostRule = allowing[0].has?.[0];
  assert.equal(hostRule?.type, "host");
  const allowed = new RegExp(`^${hostRule?.value}$`);
  assert.ok(allowed.test("admin.derivastudio.cl"));
  assert.ok(allowed.test("localhost"));
  assert.ok(!allowed.test("staff.derivastudio.cl"));
  assert.ok(!allowed.test("derivastudio.cl"));
  assert.equal(rules[0].source, "/(.*)");
  assert.equal(isStockNetworkOnlyRequest("/staff", "GET", "document"), true);
});
