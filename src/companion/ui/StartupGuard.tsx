import { ConnectionScreen, connectionButtonStyle } from "./ConnectionScreen";
import { StartupReady } from "./StartupReady";

const SLOW_START_MS = 12_000;

// Runs without the app bundle, because it covers the bundle not arriving: a
// lost script otherwise leaves the server-rendered loading screen up forever.
const script = `(function(){
var d=document.documentElement;
function show(){if(!window.__derivaReady)d.setAttribute("data-deriva-start","slow")}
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
          title="Deriva no alcanzó a abrir."
          body="Revisa tu internet y vuelve a intentar. Tus puntos siguen en tu cuenta."
          action={
            <button type="button" data-deriva-retry style={connectionButtonStyle}>
              Volver a intentar
            </button>
          }
        />
      </div>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <StartupReady />
    </>
  );
}
