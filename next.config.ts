import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";
import createNextIntlPlugin from "next-intl/plugin";
import esbuild from "esbuild";
import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";

// Static, framework-applied security headers. These complement the per-request
// Content-Security-Policy-Report-Only header that middleware.ts sets (it can't
// live here because it needs a per-request nonce).
const securityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload"
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  }
];

// Phase 2A.1 — Service worker (Serwist runtime, bundled here with esbuild).
// Next 16 builds with Turbopack, which Serwist's webpack plugin can't hook
// into, so `runAfterProductionCompile` emits `public/sw.js` from `app/sw.ts`.
// In development we skip emission entirely.
const SW_SRC = "app/sw.ts";
const SW_DEST = "public/sw.js";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Phase 2B.1 — opt into Next 16 Cache Components (PPR + `'use cache'` /
  // cacheLife / cacheTag / updateTag). With this flag on, public/menu routes
  // can mix static shell + cached menu data + dynamic islands in a single tree.
  cacheComponents: true,
  // LAN dev access: when testing on a phone over WiFi, Next.js 16 blocks
  // cross-origin requests to /_next/* by default (CSRF defense). Allowlist
  // the developer's machine LAN IP + common loopbacks so HMR + JS chunks
  // load on the device. Update this list when the Mac's LAN IP changes.
  // Pattern strings support wildcards via `*` (e.g. "192.168.*.*").
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "192.168.12.107",
    "192.168.*.*",
    "10.*.*.*"
  ],
  // Phase 2B.1 — tree-shake heavy client libs whose barrels otherwise pull in
  // unused submodules. Both packages are large enough to be worth it.
  experimental: {
    optimizePackageImports: ["firebase/auth", "@tanstack/react-query"]
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders
      }
    ];
  },
  // Dev-only API proxy: forward unmatched /api/* requests to the Go backend
  // so the browser sees every request as same-origin. The fallback phase is
  // deliberate: filesystem API handlers (including the dynamic stock routes)
  // must resolve before this catch-all can send them to Go.
  // The backend URL is configurable via DERIVA_BACKEND_PROXY_URL (defaults to
  // http://localhost:8080 — where `make api-up-firebase-emulator` listens).
  async rewrites() {
    if (process.env.NODE_ENV === "production") return [];
    const target = process.env.DERIVA_BACKEND_PROXY_URL ?? "http://localhost:8080";
    return {
      fallback: [
        {
          source: "/api/:path*",
          destination: `${target}/:path*`
        }
      ]
    };
  },
  compiler: {
    runAfterProductionCompile: async ({ projectDir, distDir }: { projectDir: string; distDir: string }) => {
      if (process.env.NODE_ENV !== "production") return;
      if (process.env.SERWIST_DISABLE === "1") return;

      // The worker precaches /offline, so fail the build if the route is gone.
      await fs.access(path.join(distDir, "server/app/(companion)/offline/page.js"));

      // Pages are not prerendered yet, so there is no HTML to hash or scan: a
      // new revision per build refetches /offline, and the worker reads the
      // page's file list from the HTML it receives.
      const manifest = [{ url: "/offline", revision: randomUUID() }];
      await esbuild.build({
        entryPoints: [path.join(projectDir, SW_SRC)],
        outfile: path.join(projectDir, SW_DEST),
        bundle: true,
        format: "iife",
        target: "es2020",
        platform: "browser",
        minify: true,
        sourcemap: false,
        legalComments: "none",
        define: {
          "process.env.NODE_ENV": '"production"',
          "self.__SW_MANIFEST": JSON.stringify(manifest)
        }
      });
      console.log(`[serwist] Precaching /offline → ${SW_DEST}`);
    }
  }
};

// next-intl plugin — aliases the request config so getRequestConfig /
// NextIntlClientProvider resolve messages. Points explicitly at our src/ path.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// withSentryConfig is safe to apply unconditionally — it only uploads source maps
// when SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT are set, and the runtime
// init early-returns when NEXT_PUBLIC_SENTRY_DSN is empty.
export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  disableLogger: true
});
