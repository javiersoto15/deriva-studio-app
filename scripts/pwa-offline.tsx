// A Next document hydrates against the requested URL, which can redirect
// anonymous users away from the fallback. Keep this document self-contained.
import { writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import OfflinePage from "../app/(companion)/offline/page";
import { locales, LOCALE_COOKIE } from "../src/i18n/locale";

const pages = locales.map(locale => {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{}}><OfflinePage /></NextIntlClientProvider>
  );
  return `<section lang="${locale}" ${locale === "es" ? "" : "hidden"}>${html}</section>`;
});
writeFileSync("public/brand/companion-offline.html", `<!doctype html>
<html lang="es-CL">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Deriva</title>
<style>*{box-sizing:border-box}body{margin:0}</style>
${pages.join("\n")}
<script>
let locale = document.cookie.match(/(?:^|; )${LOCALE_COOKIE}=([^;]+)/)?.[1];
try { locale ||= localStorage.getItem("${LOCALE_COOKIE}"); } catch {}
if (!${JSON.stringify(locales)}.includes(locale)) locale = "es";
document.documentElement.lang = locale;
document.querySelectorAll("section[lang]").forEach(section => {
  section.hidden = section.lang !== locale;
  section.querySelector("button").onclick = () => location.reload();
});
</script>
</html>`);
