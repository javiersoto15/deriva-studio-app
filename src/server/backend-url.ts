/**
 * Absolute backend base URL for server-side fetches, without a trailing slash:
 *   1. INTERNAL_API_BASE_URL: server-only, points at the private backend in
 *      prod. Avoids the public hop.
 *   2. NEXT_PUBLIC_API_BASE_URL: fallback / dev / preview.
 *   3. DERIVA_BACKEND_PROXY_URL, then http://localhost:8080 for local dev.
 *
 * NEXT_PUBLIC_API_BASE_URL is often a relative path (e.g. "/api") because the
 * browser relies on the Next rewrite to reach the Go backend. That rewrite
 * doesn't apply when Node fetches directly, so any non-absolute value means
 * "talk to the backend the rewrite would have hit."
 */
export function resolveBackendBaseUrl(): string {
  const explicit = process.env.INTERNAL_API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL;
  if (explicit && /^https?:\/\//i.test(explicit)) return explicit.replace(/\/$/, "");
  return (process.env.DERIVA_BACKEND_PROXY_URL ?? "http://localhost:8080").replace(/\/$/, "");
}
