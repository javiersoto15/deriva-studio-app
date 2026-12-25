/// <reference lib="webworker" />

// Service worker for the Deriva Companion PWA.
// Bundled into public/sw.js at production build time (see next.config.ts).
// Disabled in development.
//
// Precache: only the /offline page and the files it loads. Every other page
// keeps its own files through the _next/static rule when it is visited.
//
// Cache strategy (Phase 2A.1):
//   - Static Next.js assets (_next/static/*) → CacheFirst (filenames are content-hashed).
//   - Menu data (/menu, /carta, /api/menu*) → NetworkOnly for availability freshness.
//   - HTML navigations → NetworkFirst with /offline fallback.
//   - Google Fonts → CacheFirst.
//   - Member-private endpoints (/me/*, /api/me/*, /api/staff/*, /api/admin/*) → NetworkOnly.
//   - Barra stock page/API (/stock, /admin/stock, /api/barra-stock*) → NetworkOnly.
//     These are NEVER cached: they contain user-private data (visits, rewards, profile,
//     staff/admin payloads). Caching offline would (a) leak data across sessions on
//     shared devices and (b) display stale balances which is a trust-breaking UX bug.

import type { PrecacheEntry, RuntimeCaching, SerwistGlobalConfig } from "serwist";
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
import { staticAssetUrls } from "../src/sw/static-assets";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const nextStatic = new CacheFirst({
  cacheName: "next-static",
  plugins: [
    new ExpirationPlugin({
      maxEntries: 200,
      maxAgeSeconds: 60 * 60 * 24 * 365,
      // Count from last use, so each install renews the /offline files it
      // finds cached and files of older builds are dropped first.
      maxAgeFrom: "last-used"
    })
  ]
});

async function assetsOf(page: Response): Promise<string[]> {
  return staticAssetUrls(await page.clone().text(), page.headers.get("link"));
}

// Workers built before 2026-12-24 precached every chunk, so pages cached under
// them have files nowhere else. Activation empties that precache; move those
// files first so the pages still open offline. Best effort.
async function keepFilesOfCachedPages(): Promise<void> {
  const [precache, pages, files] = await Promise.all(
    [cacheNames.precache, "html-documents", "next-static"].map((name) => caches.open(name))
  );
  for (const page of await pages.matchAll()) {
    for (const url of await assetsOf(page)) {
      const file = await precache.match(url);
      if (file && !(await files.match(url))) await files.put(url, file);
    }
  }
}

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
    handler: nextStatic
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
  // Same-origin images.
  {
    matcher: ({ request, sameOrigin }) => sameOrigin && request.destination === "image",
    handler: new StaleWhileRevalidate({
      cacheName: "images",
      plugins: [
        new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 60 * 60 * 24 * 30 })
      ]
    })
  }
];

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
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

// Stores /offline only once every file it loads is cached. The list comes from
// the page just fetched, so page and files are always from the same build. A
// failed download fails the install: the previous worker stays and the next
// visit tries again. The root host redirects /offline; browsers that got a
// worker there long ago still need updates, so install without the page.
async function installOfflinePage(event: ExtendableEvent): Promise<void> {
  const page = await fetch("/offline", { cache: "reload" });
  if (!page.ok) throw new Error("/offline is not available");
  if (page.redirected) return;
  await Promise.all(
    (await assetsOf(page)).map(async (url) => {
      const [asset] = await Promise.all(nextStatic.handleAll({ event, request: new Request(url) }));
      if (!asset.ok) throw new Error(`${url} is not available`);
    })
  );
  const precache = await caches.open(cacheNames.precache);
  await precache.put(serwist.getPrecacheKeyForUrl("/offline")!, page);
}

// Not serwist.addEventListeners(): its install handler never settles when a
// download fails (serwist 9.5.11), which leaves the worker stuck installing.
self.addEventListener("install", (event) => {
  event.waitUntil(
    Promise.all([installOfflinePage(event), keepFilesOfCachedPages().catch(() => undefined)])
  );
});
self.addEventListener("activate", serwist.handleActivate);
self.addEventListener("fetch", serwist.handleFetch);
self.addEventListener("message", serwist.handleCache);
