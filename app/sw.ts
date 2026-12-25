/// <reference lib="webworker" />

// Service worker for the Deriva Companion PWA.
// Bundled into public/sw.js at production build time (see next.config.ts).
// Disabled in development.
//
// Nothing is precached: installing downloads nothing, so it cannot fail halfway,
// and each page's files are cached when it is visited.
//
// Cache strategy (Phase 2A.1):
//   - Static Next.js assets (_next/static/*) → CacheFirst (filenames are content-hashed).
//   - Menu data (/menu, /carta, /api/menu*) → NetworkOnly for availability freshness.
//   - HTML navigations → NetworkFirst. The /offline fallback is configured but
//     inactive: /offline has never been in the precache.
//   - Google Fonts → CacheFirst.
//   - Member-private endpoints (/me/*, /api/me/*, /api/staff/*, /api/admin/*) → NetworkOnly.
//   - Barra stock page/API (/stock, /admin/stock, /api/barra-stock*) → NetworkOnly.
//     These are NEVER cached: they contain user-private data (visits, rewards, profile,
//     staff/admin payloads). Caching offline would (a) leak data across sessions on
//     shared devices and (b) display stale balances which is a trust-breaking UX bug.

import type { RuntimeCaching } from "serwist";
import {
  cacheNames,
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  StaleWhileRevalidate
} from "serwist";
import { isFreshMenuRequest, isStockNetworkOnlyRequest, isUberEatsOAuthNetworkOnlyRequest } from "../src/sw/routing";

declare const self: ServiceWorkerGlobalScope;

// Wordmark font, loaded by globals.css. It is not under /_next/static.
const BRAND_FONT = "/brand/CrownAvenue-Regular.otf";

const runtimeCaching: RuntimeCaching[] = [
  // Member-private — NEVER cache. Privacy + freshness.
  {
    matcher: ({ url, sameOrigin }) =>
      sameOrigin &&
      (url.pathname.startsWith("/me/") ||
        url.pathname.startsWith("/api/me/") ||
        url.pathname.startsWith("/api/staff/") ||
        url.pathname.startsWith("/api/admin/")),
    handler: new NetworkOnly()
  },
  // Barra stock is authenticated and mutation-sensitive. Never let an
  // installed PWA service worker replay old counts or a stale admin shell.
  {
    matcher: ({ url, sameOrigin, request }) =>
      sameOrigin && isStockNetworkOnlyRequest(url.pathname, request.method, request.destination),
    handler: new NetworkOnly()
  },
  // OAuth callbacks carry one-time codes in their navigation URL. Never cache them.
  {
    matcher: ({ url, sameOrigin }) => sameOrigin && isUberEatsOAuthNetworkOnlyRequest(url.pathname),
    handler: new NetworkOnly()
  },
  // Next.js static chunks — safe forever (content-hashed filenames).
  {
    matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/_next/static/"),
    handler: new CacheFirst({
      cacheName: "next-static",
      plugins: [
        new ExpirationPlugin({
          maxEntries: 200,
          maxAgeSeconds: 60 * 60 * 24 * 365,
          // Drop the least recently used file. By download date, a chunk that
          // survives many deploys would go first while pages still load it.
          maxAgeFrom: "last-used"
        }),
        // If cache storage itself fails, load the file from the network.
        { handlerDidError: ({ request }) => fetch(request) }
      ]
    })
  },
  // Menu reads stay fresh after stock mutations; offline fallback is owned by
  // the document navigation strategy below.
  {
    matcher: ({ url, sameOrigin, request }) =>
      sameOrigin && isFreshMenuRequest(url.pathname, request.method),
    handler: new NetworkOnly()
  },
  // Google Fonts CSS + binaries.
  {
    matcher: ({ url }) =>
      url.origin === "https://fonts.googleapis.com" ||
      url.origin === "https://fonts.gstatic.com",
    handler: new CacheFirst({
      cacheName: "google-fonts",
      plugins: [
        new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 })
      ]
    })
  },
  // HTML navigations — network first, fall back to offline page via the fallbacks block.
  {
    matcher: ({ request, sameOrigin }) => sameOrigin && request.destination === "document",
    handler: new NetworkFirst({
      cacheName: "html-documents",
      networkTimeoutSeconds: 4,
      plugins: [
        new ExpirationPlugin({ maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 })
      ]
    })
  },
  // Same-origin images and the wordmark font.
  {
    matcher: ({ request, sameOrigin, url }) =>
      sameOrigin && (request.destination === "image" || url.pathname === BRAND_FONT),
    handler: new StaleWhileRevalidate({
      cacheName: "images",
      plugins: [
        new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 })
      ]
    })
  }
];

const serwist = new Serwist({
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching,
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document"
      }
    ]
  }
});

// Workers deployed until 2026-12 precached every build file, so pages cached
// under them have their files only there. Activating this worker empties that
// precache; copy what those pages load first, so they still open offline.
async function keepFilesOfCachedPages(): Promise<void> {
  const [precache, pages, files, images] = await Promise.all(
    [cacheNames.precache, "html-documents", "next-static", "images"].map((name) => caches.open(name))
  );
  const font = await precache.match(BRAND_FONT, { ignoreSearch: true });
  if (font) await images.put(BRAND_FONT, font);
  for (const page of await pages.matchAll()) {
    for (const [, url] of (await page.text()).matchAll(/ (?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
      const file = await precache.match(url);
      if (file && !(await files.match(url))) await files.put(url, file);
    }
  }
}

self.addEventListener("install", (event) => {
  // Best effort: a full disk must not block the update.
  event.waitUntil(keepFilesOfCachedPages().catch(() => undefined));
});
serwist.addEventListeners();
