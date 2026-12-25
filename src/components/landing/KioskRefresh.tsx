"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { KIOSK_PAGE, probeKioskPage, startKioskRefresh } from "../../lib/kiosk-refresh";

declare global {
  interface Window {
    __kioskAlive?: boolean; // read by KIOSK_BOOT_RELOAD
  }
}

const NUDGE_MS = 5 * 1000;

// Renders nothing visible. `soft` re-runs the server render in place; `reload` loads
// the whole document again. Both only after a healthy probe.
export function KioskRefresh({ mode }: { mode: "soft" | "reload" }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [, nudge] = useState(0);

  useEffect(() => {
    window.__kioskAlive = true;
    const stop = startKioskRefresh(
      (signal) => probeKioskPage(window.location.pathname + window.location.search, signal),
      () => {
        if (mode === "soft") startTransition(() => router.refresh());
        else window.location.reload();
      }
    );
    return () => {
      window.__kioskAlive = false;
      stop();
    };
  }, [mode, router]);

  // On an idle page React can leave a finished router.refresh() suspended: the
  // new data has arrived but stays off screen until some other update, which a
  // TV nobody touches only gets from the next refresh. Any state update makes
  // React try again, so send one every few seconds until the refresh commits.
  useEffect(() => {
    if (!pending) return;
    const id = window.setInterval(() => nudge((n) => n + 1), NUDGE_MS);
    return () => window.clearInterval(id);
  }, [pending]);

  return <meta name={KIOSK_PAGE} content="1" />;
}
