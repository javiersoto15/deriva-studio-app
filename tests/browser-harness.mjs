// Shared by the hand-run browser verifications under tests/*/browser. LOCAL ONLY.
// Bundles a fixture with Firebase sign-in replaced by a stub, takes stylesheets from
// the real Next pages and proxies /api and /_next to that Next server.
import { build } from "esbuild";
import { createServer, request as httpRequest } from "node:http";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** `pages` are the Next routes whose production CSS the fixture needs. */
export async function serveFixture({ next: NEXT, fixture, stub, pages }) {
  const out = await mkdtemp(path.join(tmpdir(), "deriva-browser-"));
  await build({
    entryPoints: [fixture],
    bundle: true,
    outdir: out,
    jsx: "automatic",
    tsconfig: "tsconfig.test.json",
    define: { "process.env.NODE_ENV": '"development"', "process.env": "{}" },
    plugins: [{ name: "firebase-stub", setup: (b) => b.onResolve({ filter: /auth\/firebase$/ }, () => ({ path: path.resolve(stub) })) }],
    loader: { ".css": "empty" },
  });
  // Styles and fonts come from the real Next pages so the screenshots use production CSS.
  const links = new Set();
  let htmlClass = "";
  for (const p of pages) {
    const h = await (await fetch(`${NEXT}${p}`)).text();
    htmlClass ||= h.match(/<html[^>]*class="([^"]+)"/)?.[1] ?? "";
    for (const m of h.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) links.add(`<link rel="stylesheet" href="${m[1]}">`);
  }
  const html = `<!doctype html><html lang="es-CL" class="${htmlClass}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${[...links].join("")}</head><body><div id="root"></div><script src="/app.js"></script></body></html>`;

  const server = createServer(async (req, res) => {
    if (req.url === "/app.js") {
      res.setHeader("Content-Type", "text/javascript");
      return res.end(await readFile(path.join(out, "fixture.js")));
    }
    if (req.url.startsWith("/api/") || req.url.startsWith("/_next/")) {
      const target = new URL(req.url, NEXT);
      const up = httpRequest(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      });
      up.on("error", () => res.destroy());
      return req.pipe(up);
    }
    res.setHeader("Content-Type", "text/html");
    res.end(html);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { out, server, base: `http://127.0.0.1:${server.address().port}`, stylesheets: links.size };
}
