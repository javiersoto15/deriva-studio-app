import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { build, type Plugin } from "esbuild";

const root = path.resolve(__dirname, "../..");

function clientEntries(): string[] {
  return ["app", "src"]
    .flatMap((dir) =>
      readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => path.join(dir, file))
    )
    .filter((file) => /\.tsx?$/.test(file))
    .filter((file) => /^\s*["']use client["']/m.test(readFileSync(path.join(root, file), "utf8")));
}

// Server Actions reach the browser as references, not as code.
const skipServerActions: Plugin = {
  name: "skip-server-actions",
  setup(ctx) {
    ctx.onLoad({ filter: /[\\/]src[\\/]server[\\/].*\.ts$/ }, () => ({ contents: "module.exports = {}", loader: "js" }));
  }
};

// Sentry costs every member page a large chunk. Browser reporting, if it is ever
// switched on, belongs in instrumentation-client.ts, which this check leaves out.
test("no client component reaches @sentry through its imports", async () => {
  const entryPoints = clientEntries();
  assert.ok(entryPoints.length > 50, `found only ${entryPoints.length} client entries`);

  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints,
    bundle: true,
    packages: "external",
    write: false,
    metafile: true,
    outdir: "unused",
    platform: "browser",
    jsx: "automatic",
    logLevel: "silent",
    loader: { ".css": "empty" },
    plugins: [skipServerActions]
  });

  assert.ok(metafile.inputs["src/api/client.ts"], "the API client should be part of the client graph");
  const offenders = Object.entries(metafile.inputs)
    .filter(([, input]) => input.imports.some((entry) => entry.path.startsWith("@sentry/")))
    .map(([file]) => file);
  assert.deepEqual(offenders, []);
});

test("API requests carry a fresh X-Request-Id and no trace header", async (t) => {
  const sent: Request[] = [];
  t.mock.method(globalThis, "fetch", async (request: Request) => {
    sent.push(request);
    return Response.json({});
  });
  const { apiClient } = await import("../../src/api/client");

  await apiClient.GET("/me");
  await apiClient.GET("/me");

  const ids = sent.map((request) => request.headers.get("X-Request-Id") ?? "");
  assert.equal(ids.length, 2);
  for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(ids[0], ids[1]);
  assert.ok(sent.every((request) => !request.headers.has("traceparent")));
});
