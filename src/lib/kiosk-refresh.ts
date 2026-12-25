// Self-healing refresh for the in-store TVs (/sala, /abierto).
//
// Refreshing into an offline moment or a 5xx replaces the page with an error
// screen that has no timer, so the TV stays dead until someone touches it.
// Probe first and refresh only on a healthy answer; otherwise the last good
// plate stays up and the probe repeats until the page is back.

export const REFRESH_MS = 10 * 60 * 1000;
export const RETRY_MS = 30 * 1000;
export const PROBE_TIMEOUT_MS = 20 * 1000;

// Attribute CrossfadeRotator puts on its wrapper, i.e. inside the request-time
// part of the page and in neither the static shell nor the Suspense fallbacks.
export const KIOSK_READY = "data-kiosk-ready";

// A HEAD or a bare status check is not enough: these pages are partially
// prerendered, so the CDN answers 200 from the static shell even when the
// request-time render behind it fails. Read the whole document and require the
// rendered plate (`attr="`, which the serialized RSC payload never contains)
// and the closing tag.
export async function probeKioskPage(url: string, signal: AbortSignal): Promise<boolean> {
  const res = await fetch(url, { cache: "no-store", signal });
  if (!res.ok) return false;
  const html = await res.text();
  return html.includes(`${KIOSK_READY}="`) && html.includes("</html>");
}

// One self-rescheduling timer, so probes can never overlap. Returns the stop
// function. AbortSignal.timeout is avoided: older TV browsers lack it.
export function startKioskRefresh(
  probe: (signal: AbortSignal) => Promise<boolean>,
  refresh: () => void
): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let controller: AbortController | undefined;

  const run = async () => {
    const current = (controller = new AbortController());
    const timeout = setTimeout(() => current.abort(), PROBE_TIMEOUT_MS);
    let healthy = false;
    try {
      healthy = await probe(current.signal);
    } catch {
      // Offline, timed out or cut off: same as unhealthy.
    }
    clearTimeout(timeout);
    if (stopped) return;
    // Reschedule before refreshing, so a refresh that stalls or throws cannot
    // end the loop.
    timer = setTimeout(run, healthy ? REFRESH_MS : RETRY_MS);
    if (healthy) {
      try {
        refresh();
      } catch {
        // Next cycle tries again.
      }
    }
  };

  timer = setTimeout(run, REFRESH_MS);
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
  };
}

// Inline (ES5, outside the bundle) safety net for /abierto: if the client
// helper is not running (bundle failed to load, or an error screen unmounted
// it) keep the plain 10-minute reload the page had with <meta refresh>.
export const KIOSK_BOOT_RELOAD = `setInterval(function(){if(!window.__kioskAlive)location.reload()},${REFRESH_MS})`;
