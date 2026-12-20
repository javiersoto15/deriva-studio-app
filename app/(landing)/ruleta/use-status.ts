"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { statusStateFromResponse, type StatusState } from "../../../src/lib/tgc-ruleta";

/** How often the live numbers refresh while the page is visible. */
const POLL_MS = 15_000;
/** A failed refresh keeps the last good numbers this long, then says so. */
const KEEP_STALE_MS = 60_000;

/**
 * Live prize stock and chances from /api/ruleta/status. Refreshes on mount,
 * every 15 s while the tab is visible, when the tab regains focus or comes
 * back from bfcache, and whenever `refresh()` is called (after a spin). Out-
 * of-order answers are dropped, so an older response never overwrites a
 * newer one.
 */
export function useRuletaStatus(): { state: StatusState; refresh: () => void } {
  const [state, setState] = useState<StatusState>({ status: "loading" });
  const seq = useRef(0);
  const inflight = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    inflight.current?.abort();
    const controller = new AbortController();
    inflight.current = controller;
    const id = ++seq.current;
    void (async () => {
      let next: StatusState;
      try {
        const res = await fetch("/api/ruleta/status", { cache: "no-store", signal: controller.signal });
        const body = res.status === 200 ? await res.json().catch(() => null) : null;
        next = statusStateFromResponse(res.status, body);
      } catch {
        if (controller.signal.aborted) return;
        next = { status: "unavailable" };
      }
      if (id !== seq.current) return;
      setState((prev) =>
        next.status === "unavailable" && prev.status === "live" && Date.now() - prev.at < KEEP_STALE_MS
          ? prev
          : next
      );
    })();
  }, []);

  useEffect(() => {
    let timer: number | null = null;
    const visible = () => document.visibilityState === "visible";
    const schedule = () => {
      if (timer) window.clearInterval(timer);
      timer = visible() ? window.setInterval(refresh, POLL_MS) : null;
    };
    const onVisibility = () => {
      if (visible()) refresh();
      schedule();
    };
    refresh();
    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      if (timer) window.clearInterval(timer);
      inflight.current?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [refresh]);

  return { state, refresh };
}
