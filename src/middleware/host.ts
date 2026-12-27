import { type NextRequest, NextResponse } from "next/server";

import { LOCALE_COOKIE, defaultLocale, isLocale } from "../i18n/locale";

// Production: host-based routing + path-prefix gating into Next.js route groups.
// Dev / preview: path-prefix fallback (/app, /staff, /admin → companion/staff/admin).
//
// Route groups in app/ don't add URL segments, so /inicio resolves against
// (companion)/inicio/page.tsx regardless of host. That means we have to gate
// at the path level: each host is allowed to serve only the top-level path
// segments owned by its surface, plus shared infra (Next chunks, /api, service
// worker, manifest, sitemap, robots, icons). Anything else gets redirected
// (302) to the host's surface root.

const COMPANION_PREFIX = "/app";
const STAFF_PREFIX = "/staff";
const ADMIN_PREFIX = "/admin";

// Top-level segments served on every host: framework + PWA + crawler files.
// Service worker, manifest, and Next chunks are loaded under the same paths
// on both surfaces — they must never be redirected.
const SHARED_INFRA_PREFIXES = [
  "/_next",
  "/api",
  "/sw.js",
  "/manifest.webmanifest",
  "/sitemap.xml",
  "/robots.txt",
  "/llms.txt",
  "/favicon.ico",
  "/icon", // app/icon.tsx (dynamic favicon; was static /icon.svg)
  "/apple-icon.png",
  "/opengraph-image",
  // Static assets served from public/ that both surfaces reference (logos,
  // isotipos, OG fallbacks, email artwork). Any new top-level public/ folder
  // accessed from both hosts needs to be added here.
  "/brand"
] as const;

// Top-level path segments owned by the landing surface (apex host).
// Mirrors directories under app/(landing)/. Add a new entry here whenever a
// new top-level route is added to the landing route group. Nested routes
// (e.g. /menu/foo) ride along under their parent prefix.
const LANDING_PREFIXES = [
  "/menu",
  // `/menu-ejecutivo` is a SIBLING of `/menu`, not a child: matchesPrefix only
  // accepts an exact hit or a following slash, so `/menu` never covered it and
  // the apex fallback 302'd it to `/`. Any future `/menu-*` route needs its own
  // entry here for the same reason.
  "/menu-ejecutivo",
  "/menu-display",
  "/abierto",
  "/sala",
  "/privacidad",
  "/resenas",
  "/deriva-match-up",
  // Deriva On Wheels — the coffee-cart events page every flyer/roll-up/tent
  // card QR points at. Print collateral hard-codes this URL; never rename.
  "/eventos",
  "/unsubscribe",
  "/companion",
  // Event promo landings (/promo?evento=tgc). The Trading Fest flyer QR is
  // printed with this URL; never rename. Was listed as shared infra for a
  // public/promo folder that never existed, which also served it on app.
  "/promo",
  // Trading Fest prize roulette (instant play after purchase validation).
  // Printed material points here; never rename while the event is live.
  "/ruleta"
] as const;

// Top-level path segments owned by the companion surface (app. host).
// Mirrors directories under app/(companion)/.
const COMPANION_PREFIXES = [
  "/inicio",
  "/hoy",
  "/carta",
  "/cartera",
  "/codigo",
  "/canjear",
  "/actividad",
  "/estudio",
  "/favoritos",
  "/feedback",
  "/ingresar",
  "/sumar-visita",
  "/verificar-email",
  "/offline"
] as const;

function matchesPrefix(pathname: string, prefixes: readonly string[]): boolean {
  return prefixes.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );
}

function isSharedInfra(pathname: string): boolean {
  return matchesPrefix(pathname, SHARED_INFRA_PREFIXES);
}

function isPreviewHost(host: string): boolean {
  return (
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.endsWith(".vercel.app")
  );
}

function withSurfaceHeader(
  request: NextRequest,
  surface: "landing" | "companion" | "staff" | "admin"
): Headers {
  const headers = new Headers(request.headers);
  headers.set("x-deriva-surface", surface);
  return headers;
}

function redirectTo(request: NextRequest, pathname: string): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  // 302 (not 308): wrong-host visits may be bookmarked. Keeping the redirect
  // non-permanent leaves room to change the gating rule later without
  // browsers caching the redirect into oblivion.
  return NextResponse.redirect(url, 302);
}

// /menu's edge-cached shell holds the Spanish entrance. A visitor with another
// language or a `?puerta=` deep link gets the request-time render of the same
// page instead, so they never see the wrong language or view first.
function landingResponse(request: NextRequest): NextResponse {
  const init = { request: { headers: withSurfaceHeader(request, "landing") } };
  const url = request.nextUrl.clone();
  const locale = request.cookies.get(LOCALE_COOKIE)?.value;
  if (url.pathname === "/menu" && ((isLocale(locale) && locale !== defaultLocale) || url.searchParams.has("puerta"))) {
    url.pathname = "/menu/en-vivo";
    return NextResponse.rewrite(url, init);
  }
  return NextResponse.next(init);
}

export function routeByHost(request: NextRequest): NextResponse {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const url = request.nextUrl.clone();
  const pathname = url.pathname;

  // Dev / preview: keep the path-prefix fallback so we can exercise each
  // surface on localhost / *.vercel.app without DNS. No allowlist gating
  // here — previews are for testing, not production traffic.
  if (isPreviewHost(host)) {
    if (pathname === COMPANION_PREFIX || pathname.startsWith(`${COMPANION_PREFIX}/`)) {
      url.pathname = pathname.slice(COMPANION_PREFIX.length) || "/inicio";
      if (url.pathname === "/") url.pathname = "/inicio";
      return NextResponse.rewrite(url, {
        request: { headers: withSurfaceHeader(request, "companion") }
      });
    }
    if (pathname === STAFF_PREFIX || pathname.startsWith(`${STAFF_PREFIX}/`)) {
      url.pathname = pathname.slice(STAFF_PREFIX.length) || "/staff";
      if (url.pathname === "/") url.pathname = "/staff";
      return NextResponse.rewrite(url, {
        request: { headers: withSurfaceHeader(request, "staff") }
      });
    }
    if (pathname === ADMIN_PREFIX || pathname.startsWith(`${ADMIN_PREFIX}/`)) {
      url.pathname = pathname.slice(ADMIN_PREFIX.length) || "/match-up";
      if (url.pathname === "/") url.pathname = "/match-up";
      return NextResponse.rewrite(url, {
        request: { headers: withSurfaceHeader(request, "admin") }
      });
    }
    return landingResponse(request);
  }

  // Production hosts. Each branch gates its allowlist + redirects strays.

  // app.derivastudio.cl — companion surface.
  if (host.startsWith("app.")) {
    if (isSharedInfra(pathname)) {
      return NextResponse.next({
        request: { headers: withSurfaceHeader(request, "companion") }
      });
    }
    if (pathname === "/privacidad") {
      const privacyUrl = new URL(`${pathname}${url.search}`, "https://derivastudio.cl");
      return NextResponse.redirect(privacyUrl, 302);
    }
    if (pathname === "/" || pathname === "") {
      url.pathname = "/inicio";
      return NextResponse.rewrite(url, {
        request: { headers: withSurfaceHeader(request, "companion") }
      });
    }
    if (matchesPrefix(pathname, COMPANION_PREFIXES)) {
      return NextResponse.rewrite(url, {
        request: { headers: withSurfaceHeader(request, "companion") }
      });
    }
    // Landing path landed on the app host — bounce to the companion root.
    return redirectTo(request, "/inicio");
  }

  // staff. / admin. — not yet public. Keep the existing rewrite-only behavior
  // (no allowlist gating) until those surfaces ship. Shared infra still passes.
  if (host.startsWith("staff.")) {
    if (pathname === "/" || pathname === "") url.pathname = "/staff";
    return NextResponse.rewrite(url, {
      request: { headers: withSurfaceHeader(request, "staff") }
    });
  }
  if (host.startsWith("admin.")) {
    // admin. root lands on the live Match Up staff tool (the /admin-console
    // stub isn't shipped yet). Other admin paths rewrite as-is.
    if (pathname === "/" || pathname === "") url.pathname = "/match-up";
    return NextResponse.rewrite(url, {
      request: { headers: withSurfaceHeader(request, "admin") }
    });
  }

  // Apex (derivastudio.cl) — landing surface.
  if (isSharedInfra(pathname)) {
    return NextResponse.next({
      request: { headers: withSurfaceHeader(request, "landing") }
    });
  }
  if (pathname === "/" || pathname === "") {
    return NextResponse.next({
      request: { headers: withSurfaceHeader(request, "landing") }
    });
  }
  if (matchesPrefix(pathname, LANDING_PREFIXES)) {
    return landingResponse(request);
  }
  // Companion path landed on the apex host — bounce home.
  return redirectTo(request, "/");
}
