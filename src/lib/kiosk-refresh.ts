// Self-healing refresh for the in-store TVs (/sala, /abierto).
//
// Refreshing into an offline moment or a 5xx replaces the page with an error
// screen that has no timer, so the TV stays dead until someone touches it.
// Probe first and refresh only on a healthy answer; otherwise the last good
// plate stays up and the probe repeats until the page is back.

export const REFRESH_MS = 10 * 60 * 1000;
export const RETRY_MS = 30 * 1000;
export const PROBE_TIMEOUT_MS = 20 * 1000;
// Only ever added, so the two delays above stay the minimum. TVs that boot
// together (power cut) or wait out the same outage drift apart.
export const REFRESH_JITTER_MS = 60 * 1000;
export const RETRY_JITTER_MS = 15 * 1000;

// Attribute CrossfadeRotator puts on its wrapper, i.e. inside the request-time
// part of the page and in neither the static shell nor the Suspense fallbacks.
export const KIOSK_READY = "data-kiosk-ready";
// <meta name> KioskRefresh puts in the static shell: "this page renders
// KIOSK_READY". A version without it (a rollback) is judged by its status only,
// or TVs still running this code would wait forever for a missing marker.
export const KIOSK_PAGE = "deriva-kiosk";

// A HEAD or a bare status check is not enough: these pages are partially
// prerendered, so the CDN answers 200 from the static shell even when the
// request-time render behind it fails. Read the whole document and require the
// rendered plate (`attr="`, which the serialized RSC payload never contains)
// and the closing tag. "/_next/" tells this app from any other 200.
export async function probeKioskPage(url: string, signal: AbortSignal): Promise<boolean> {
  const res = await fetch(url, { cache: "no-store", signal });
  if (!res.ok || res.redirected) return false;
  const html = await res.text();
  if (!html.includes("/_next/") || !html.includes("</html>")) return false;
  return html.includes(`${KIOSK_READY}="`) || !html.includes(`name="${KIOSK_PAGE}"`);
}

// One self-rescheduling timer, so probes can never overlap. Returns the stop
// function. AbortSignal.timeout is avoided: older TV browsers lack it. Without
// fetch or AbortController it falls back to the unconditional refresh.
export function startKioskRefresh(
  probe: (signal: AbortSignal) => Promise<boolean>,
  refresh: () => void
): () => void {
  if (typeof fetch !== "function" || typeof AbortController !== "function") {
    const id = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(id);
  }

  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let controller: AbortController | undefined;

  const next = (healthy: boolean) => {
    const jitter = Math.random() * (healthy ? REFRESH_JITTER_MS : RETRY_JITTER_MS);
    timer = setTimeout(run, (healthy ? REFRESH_MS : RETRY_MS) + jitter);
  };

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
    next(healthy);
    if (healthy) {
      try {
        refresh();
      } catch {
        // Next cycle tries again.
      }
    }
  };

  next(true);
  return () => {
    stopped = true;
    clearTimeout(timer);
    controller?.abort();
  };
}

// Inline (ES5, outside the bundle) safety net for /abierto: if the client
// helper is not running (bundle failed to load, or an error screen unmounted
// it) keep the 10-minute reload the page had with <meta refresh>, but not into
// an outage.
export const KIOSK_BOOT_RELOAD = `setInterval(function(){
if(window.__kioskAlive)return;
if(!window.XMLHttpRequest)return location.reload();
var x=new XMLHttpRequest();
x.onload=function(){if(x.status===200&&!window.__kioskAlive)location.reload()};
x.open("GET",location.href);
x.timeout=${PROBE_TIMEOUT_MS};
x.send()
},${REFRESH_MS}+Math.random()*${REFRESH_JITTER_MS})`;
