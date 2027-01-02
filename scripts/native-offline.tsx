// Keep the bundled fallback tied to Deriva Front's existing offline page.
// There is no Next runtime during a disconnected first launch.
import { writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import OfflinePage from "../app/(companion)/offline/page";
import config from "../capacitor.config";

const url = config.server?.url;
if (!url || new URL(url).protocol !== "https:") throw new Error("Missing Companion origin");
const page = renderToStaticMarkup(<NextIntlClientProvider locale="es" messages={{}}><OfflinePage /></NextIntlClientProvider>);
if (!page.includes("<button")) throw new Error("Missing offline retry control");
writeFileSync("native-shell/offline.html", `<!doctype html>
<html lang="es-CL">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Deriva</title>
<style>*{box-sizing:border-box}body{margin:0}</style>
${page}
<script>
function retry() { location.replace(${JSON.stringify(url)}); }
document.querySelector("button").addEventListener("click", retry);
window.addEventListener("online", retry, { once: true });
</script>
</html>
`);
