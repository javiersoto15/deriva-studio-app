import assert from "node:assert/strict";
import test from "node:test";
import { nativeJSON } from "../../src/api/companion-fetch";

const base = "https://api.example.test";
test("native request preserves JSON, headers, URL and a rejected claim", async () => {
  const request = new Request(base + "/me/receipt-claims?locale=es-CL", {
    method: "POST", headers: { "Content-Type": "application/json", "X-Request-ID": "example" },
    body: JSON.stringify({ transaction_code: "fixture" })
  });
  const response = await nativeJSON(request, base, async (options) => {
    assert.equal(options.method, "POST");
    assert.equal(options.url, request.url);
    assert.equal(options.headers?.["x-request-id"], "example");
    assert.equal(options.disableRedirects, true);
    assert.deepEqual(options.data, { transaction_code: "fixture" });
    return { status: 409, data: { message: "Duplicate" }, headers: {}, url: options.url };
  });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { message: "Duplicate" });
});

test("native transport rejects unrelated hosts and discarded results", async () => {
  await assert.rejects(nativeJSON(new Request("https://other.example/"), base, async () => assert.fail()), /origin/);
  const controller = new AbortController();
  await assert.rejects(nativeJSON(new Request(base, { signal: controller.signal }), base, async () => {
    controller.abort();
    return { status: 200, data: {}, headers: {}, url: base };
  }), { name: "AbortError" });
});

test("a 204 response never contains a body", async () => {
  const response = await nativeJSON(new Request(base), base, async () => ({
    status: 204, data: {}, headers: {}, url: base
  }));
  assert.equal(response.body, null);
});
