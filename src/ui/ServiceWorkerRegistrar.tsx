"use client";

// Phase 2A.1 — Service-worker registration for the Companion app.
// Mounted only in the companion layout so we don't register on landing/staff/admin.
// Idempotent; the browser deduplicates registrations against the same scope.

import { useEffect } from "react";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_COMPANION_BUNDLED === "true") return;
    if (!("serviceWorker" in navigator)) return;

    let registration: ServiceWorkerRegistration | undefined;
    let disposed = false;
    let checkedAt = 0;
    const check = () => {
      if (!registration || document.hidden || !navigator.onLine || Date.now() - checkedAt < 60_000) return;
      checkedAt = Date.now();
      // Pick up a release on resume without interrupting a redemption or a form.
      void registration.update().catch(() => { checkedAt = 0; });
    };
    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
        if (disposed) return;
        document.addEventListener("visibilitychange", check);
        window.addEventListener("online", check);
        window.addEventListener("pageshow", check);
      } catch (err) {
        console.warn("[sw] registration failed", err);
      }
    };
    const timer = window.setTimeout(() => void register(), 1000);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("pageshow", check);
    };
  }, []);

  return null;
}
