// Bounded in-memory sliding-window throttle, keyed per visitor. Best effort:
// it lives per server instance (Fluid Compute reuses instances, so it does
// catch rapid repeats) and the backend applies the authoritative per-address
// and aggregate mail limits behind it.

export type ThrottleResult = { ok: true } | { ok: false; retryAfter: number };

export type VisitorThrottle = {
  hit(key: string, now?: number): ThrottleResult;
  size(): number;
};

export function createVisitorThrottle({
  windowMs,
  max,
  maxKeys
}: {
  windowMs: number;
  max: number;
  maxKeys: number;
}): VisitorThrottle {
  const hits = new Map<string, number[]>();

  function prune(now: number) {
    for (const [k, ts] of hits) {
      if (ts[ts.length - 1] <= now - windowMs) hits.delete(k);
    }
    // Still full (a flood of distinct keys): drop the oldest entries. Map
    // iteration order is insertion order.
    while (hits.size >= maxKeys) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }

  return {
    hit(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => t > now - windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return { ok: false, retryAfter: Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000)) };
      }
      if (!hits.has(key) && hits.size >= maxKeys) prune(now);
      recent.push(now);
      hits.delete(key); // re-insert so insertion order tracks recency
      hits.set(key, recent);
      return { ok: true };
    },
    size: () => hits.size
  };
}

/**
 * The visitor's address as Vercel's edge reports it. Vercel overwrites these
 * headers with the real client IP, so they cannot be spoofed by the browser
 * on Vercel. Used only as an in-memory throttle key: never forwarded or logged.
 */
export function trustedClientIp(get: (name: string) => string | null): string | null {
  const v =
    get("x-vercel-forwarded-for") ?? get("x-real-ip") ?? get("x-forwarded-for");
  const first = v?.split(",")[0]?.trim();
  return first ? first : null;
}
