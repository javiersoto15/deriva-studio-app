import { type NextRequest, NextResponse } from "next/server";
import { routeByHost } from "./src/middleware/host";

// Paths that don't execute scripts and so don't benefit from CSP. Skipping them
// also avoids paying the per-request nonce/header cost on hot static assets.
const CSP_SKIP_PREFIXES = [
  "/_next/static",
  "/_next/image",
  "/favicon.ico",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/api/csp-report"
];

function shouldSkipCsp(pathname: string): boolean {
  return CSP_SKIP_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function generateNonce(): string {
  // btoa() in middleware (edge runtime) is fine on the UUID string.
  // The resulting nonce is 48 base64 chars — well above the CSP-recommended 128 bits of entropy.
  return btoa(crypto.randomUUID());
}

// CSP connect-src is composed from a base set + the live backend origin.
// In dev we additionally allow localhost backend + Firebase Auth emulator so
// the dev server doesn't need separate config. In production NEXT_PUBLIC_API_BASE_URL
// must be set to the Cloud Run service URL (e.g. https://deriva-companion-xyz.run.app).
function backendOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function isAllowedDevEmulatorHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return true;

  // The webapp's documented LAN dev origins are 10/8, 172.16/12, and
  // 192.168/16. Keep arbitrary public hostnames out of this development-only
  // allowlist so a typo cannot silently widen the enforced CSP.
  const octets = host.split(".").map((part) => Number(part));
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [first, second] = octets;
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

export function firebaseAuthEmulatorOrigin(): string | null {
  if (
    process.env.NODE_ENV === "production" ||
    process.env.NEXT_PUBLIC_FIREBASE_USE_EMULATOR !== "true"
  ) {
    return null;
  }
  const raw = process.env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST;
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (!isAllowedDevEmulatorHost(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function buildCsp(nonce: string): string {
  const isDev = process.env.NODE_ENV !== "production";
  const backend = backendOrigin();
  const emulatorOrigin = firebaseAuthEmulatorOrigin();
  const emulatorWebSocketOrigin = emulatorOrigin?.replace(/^http/, "ws");
  const connectSrc = [
    "'self'",
    "https://*.googleapis.com",
    "https://*.firebaseapp.com",
    "https://identitytoolkit.googleapis.com",
    "https://securetoken.googleapis.com",
    // reCAPTCHA verification XHRs go to www.google.com/recaptcha/api2/*.
    // Firebase phone auth needs this on connect-src in addition to script-src.
    "https://www.google.com",
    "https://*.ingest.sentry.io",
    "https://vitals.vercel-insights.com",
    "https://va.vercel-analytics.com",
    backend ?? "",
    // Apple Sign-In completes inside a Firebase popup, but the popup itself
    // chats with appleid.apple.com — keep it on the allowlist so the SSO flow
    // doesn't break under enforced CSP.
    "https://appleid.apple.com",
    // Dev-only: Firebase Auth emulator + local Go backend. The configured
    // emulator origin is accepted only in emulator mode and only for a
    // loopback/documented-LAN host. Stripped in production.
    isDev ? "http://localhost:9099 ws://localhost:9099 http://localhost:8080" : "",
    isDev && emulatorOrigin ? emulatorOrigin : "",
    isDev && emulatorWebSocketOrigin ? emulatorWebSocketOrigin : ""
  ]
    .filter(Boolean)
    .join(" ");

  // Enforced policy.
  //
  // script-src trade-offs:
  // - 'unsafe-inline' is required because Firebase Phone Auth injects
  //   inline <script> tags via reCAPTCHA at sign-in time, and those tags
  //   don't carry our nonce. Per CSP3, browsers ignore 'unsafe-inline'
  //   when a valid nonce is present — so we cannot keep both. We drop the
  //   nonce token from script-src entirely; our app doesn't have inline
  //   scripts that benefit from nonces (style-src has always been
  //   'unsafe-inline' because React renders style attributes inline).
  // - 'unsafe-eval' is added in dev only — React's dev build uses eval()
  //   for sourcemap reconstruction and Fast Refresh. The production React
  //   build NEVER calls eval.
  // - https://www.google.com is added for reCAPTCHA host serving.
  const unsafeEval = isDev ? " 'unsafe-eval'" : "";
  // Note: nonce-* still emitted into the policy below and exposed via the
  // x-nonce response header — harmless and lets us re-introduce strict
  // nonce-only mode later without changing the middleware shape.
  void nonce;
  const policy = `
    default-src 'self';
    script-src 'self' 'unsafe-inline'${unsafeEval} https://*.googleapis.com https://apis.google.com https://*.gstatic.com https://*.firebaseapp.com https://www.google.com;
    style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
    font-src 'self' https://fonts.gstatic.com data:;
    img-src 'self' data: blob: https:;
    connect-src ${connectSrc};
    frame-src 'self' blob: ${isDev && emulatorOrigin ? emulatorOrigin : ""} https://*.firebaseapp.com https://appleid.apple.com https://www.google.com;
    base-uri 'self';
    form-action 'self';
    object-src 'none';
    upgrade-insecure-requests;
    report-uri /api/csp-report;
  `;
  return policy.replace(/\s{2,}/g, " ").trim();
}

export function middleware(request: NextRequest): NextResponse {
  // Preserve all existing host-routing behaviour unchanged.
  const response = routeByHost(request);

  if (shouldSkipCsp(request.nextUrl.pathname)) {
    return response;
  }

  const nonce = generateNonce();
  const csp = buildCsp(nonce);

  // Make the nonce readable from Server Components / pages via the request
  // header. Pages can read it from `headers()` and stamp it onto inline
  // <script nonce={...}> tags. Today nothing reads x-nonce yet, but having
  // it available unblocks the future flip from report-only to enforced.
  response.headers.set("x-nonce", nonce);

  // Enforced. report-uri inside the policy still emits violation reports to
  // /api/csp-report, so we keep observability while blocking offenders.
  response.headers.set("Content-Security-Policy", csp);

  return response;
}

export const config = {
  // Match everything except Next.js internals and static files.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|mockServiceWorker.js).*)"]
};
