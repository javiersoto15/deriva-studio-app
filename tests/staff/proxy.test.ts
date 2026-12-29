import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { GET, POST } from "../../app/api/staff/attendance/route";
import { GET as listExceptions } from "../../app/api/staff/attendance/exceptions/route";
import { POST as reviewException } from "../../app/api/staff/attendance/exceptions/[id]/route";
import { GET as readTeam } from "../../app/api/staff/attendance/team/route";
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

test("reviews forward to one fixed route and keep the caller's identity", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json({ message: "denied" }, { status: 403 });
  };
  const headers = { authorization: "Bearer jefa" };
  const body = '{"decision":"rejected","reason":"No estaba en el local"}';
  const review = (id: string, payload: string | undefined = body) =>
    reviewException(new NextRequest(`${URL_}/exceptions/x`, { method: "POST", headers, body: payload }), {
      params: Promise.resolve({ id })
    });
  try {
    assert.equal((await listExceptions(new NextRequest(`${URL_}/exceptions`))).status, 401);
    const list = await listExceptions(new NextRequest(`${URL_}/exceptions`, { headers }));
    assert.equal(list.status, 403);
    assert.match(list.headers.get("cache-control") ?? "", /no-store/);
    assert.equal((await review("us_1:7")).status, 403);
    assert.ok(calls[0].url.endsWith("/staff/attendance/exceptions"));
    assert.ok(calls[1].url.endsWith("/staff/attendance/exceptions/us_1%3A7"));
    assert.equal(calls[1].init?.body, body);
    assert.equal(new Headers(calls[1].init?.headers).get("authorization"), "Bearer jefa");
    for (const id of ["..", "a/b", "a?b", "", "a b"]) assert.equal((await review(id)).status, 400, id);
    assert.equal((await review("e1", "")).status, 400);
    assert.equal(calls.length, 2);
  } finally {
    globalThis.fetch = original;
  }
});

test("the team month is required, validated and forwarded with the caller's identity", async () => {
  const original = globalThis.fetch;
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json({ message: "denied" }, { status: 403 });
  };
  const get = (query: string, headers: Record<string, string> = { authorization: "Bearer duena" }) =>
    readTeam(new NextRequest(`${URL_}/team${query}`, { headers }));
  try {
    assert.equal((await get("?month=2026-12", {})).status, 401);
    for (const query of ["", "?month=", "?month=2026-13", "?month=2026-1", "?month=2026-12%26id=x", "?month=2026-12&month=2026-11"])
      assert.equal((await get(query)).status, 400, query);
    assert.equal(calls.length, 0);
    const answer = await get("?month=2026-12&role=owner");
    assert.equal(answer.status, 403);
    assert.match(answer.headers.get("cache-control") ?? "", /no-store/);
    assert.ok(calls[0].url.endsWith("/staff/attendance/team?month=2026-12"));
    assert.equal(new Headers(calls[0].init?.headers).get("authorization"), "Bearer duena");
  } finally {
    globalThis.fetch = original;
  }
});
