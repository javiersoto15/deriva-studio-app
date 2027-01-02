import { LOCALE_COOKIE } from "../../i18n/locale";
import { ConnectionScreen, connectionButtonStyle } from "./ConnectionScreen";
import { connectionCopy } from "./connection-copy";
import { StartupReady } from "./StartupReady";

const SLOW_START_MS = 12_000;
const { es, ...translated } = connectionCopy;

// Runs without the app bundle, because it covers the bundle not arriving: a
// lost script otherwise leaves the server-rendered loading screen up forever.
// It translates the text only when it shows it, after React had its chance.
const script = `(function(){
var d=document.documentElement,copy=${JSON.stringify(translated)};
function text(){
var m=document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=([^;]+)/),l=m&&m[1];
try{l=l||localStorage.getItem("${LOCALE_COOKIE}")}catch(e){}
var c=copy[l];if(!c)return;
document.querySelectorAll(".c-start [data-copy]").forEach(function(n){n.textContent=c[n.getAttribute("data-copy")]})}
function show(){if(!window.__derivaReady){text();d.setAttribute("data-deriva-start","slow")}}
setTimeout(show,${SLOW_START_MS});
addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&/\\/_next\\//.test(t.src))show()},true);
addEventListener("click",function(e){var t=e.target;if(t&&t.closest&&t.closest("[data-deriva-retry]"))location.reload()});
})()`;

/** Covers a launch where the page arrived but the app did not start. */
export function StartupGuard() {
  return (
    <>
      <div className="c-start" role="alert">
        <ConnectionScreen
          title={<span data-copy="slow">{es.slow}</span>}
          body={<span data-copy="body">{es.body}</span>}
          address={<span data-copy="address">{es.address}</span>}
          action={
            <button type="button" data-deriva-retry data-copy="retry" style={connectionButtonStyle}>
              {es.retry}
            </button>
          }
        />
      </div>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <StartupReady />
    </>
  );
}
