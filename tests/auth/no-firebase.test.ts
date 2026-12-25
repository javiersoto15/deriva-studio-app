import assert from "node:assert/strict";
import test from "node:test";

for (const name of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"]) {
  delete process.env[`NEXT_PUBLIC_FIREBASE_${name}`];
}

test("without Firebase (local dev) member requests still reach the mocked API", async () => {
  let authorization: string | null | undefined;
  globalThis.fetch = (async (request: Request) => {
    authorization = request.headers.get("authorization");
    return Response.json({});
  }) as typeof fetch;
  await (await import("../../src/api/client")).apiClient.GET("/me");
  assert.equal(authorization, null);
});
