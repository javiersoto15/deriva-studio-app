import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { isFiestasPatriasWindow } from "../../../src/lib/fiestas-patrias";
import { getEditionMarkUppercase } from "../../../src/lib/edition";
import {
  getPublicExecutiveMenu,
  getPublicMenuView,
  type ExecutiveMenu
} from "../../../src/api/server";
import { CrossfadeRotator } from "../../../src/components/landing/CrossfadeRotator";
import { KioskRefresh } from "../../../src/components/landing/KioskRefresh";
import { KIOSK_BOOT_RELOAD } from "../../../src/lib/kiosk-refresh";
import {
  AbiertoStage,
  LUNCH_TAKEOVER,
  STAGES,
  bricolage,
  currentStage,
  minutesNow,
  type Stage
} from "./stages";
import "./abierto.css";

export const metadata: Metadata = {
  title: { absolute: "Abierto · Deriva Coffee Studio" },
  description: "Pantalla vertical de barra — abierto hoy.",
  robots: { index: false, follow: false }
};

export const viewport: Viewport = { themeColor: "#F4EFE6" };

// Capitalised Spanish weekday in Chilean time — "Lunes", "Martes", … — for
// the Menu Ejecutivo kicker.
function santiagoWeekday(now: Date): string {
  const wd = new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    weekday: "long"
  }).format(now);
  return wd.charAt(0).toUpperCase() + wd.slice(1);
}

// Menu Ejecutivo runs Lunes a viernes. This is NOT the carta's
// getCurrentSchedule() (which treats Fri as "weekend" for the full menu) —
// the executive lunch still runs on Fridays, so gate on the real weekday.
function isMenuEjecutivoDay(now: Date): boolean {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santiago",
    weekday: "short"
  }).format(now);
  return weekday !== "Sat" && weekday !== "Sun";
}

// Menu Ejecutivo · v3 (2026-11-30). Port of the IG story template at
// 09_marketing/posts/work/menu-ejecutivo-v3/story.html, scaled up for reading
// from the street: price hero, then the day's dishes in Bricolage (the live
// /menu font). Fondo B is the always-on Ensalada proteica (a program constant,
// not the backend note). Same L·D·L·D·L weekday rotation as the stories.
const EJEC_PHOTO = "https://media.derivastudio.cl/promos/menu-ejecutivo-entrada-interior.jpg";
const EJEC_PROTEICA = "Ensalada proteica";

// Server-side fit: Bricolage 700 averages ~0.52em per glyph, so pick the
// largest size (≤ max) that keeps `name` within `lines` lines of `width` px.
// Deterministic and JS-free, which matters on the kiosk TV.
function fitDish(name: string, width: number, lines: number, max: number, min: number): number {
  const ideal = Math.floor((width * lines) / (Math.max(name.length, 1) * 0.52));
  return Math.max(min, Math.min(max, ideal));
}

function isLightEjecutivoDay(now: Date): boolean {
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: "America/Santiago", weekday: "short" }).format(now);
  return wd === "Mon" || wd === "Wed" || wd === "Fri";
}

function AbiertoEjecutivo({ executive, theme }: { executive: ExecutiveMenu; theme?: "light" | "dark" }) {
  const now = new Date();
  const editionMark = getEditionMarkUppercase(now);
  const light = theme ? theme === "light" : isLightEjecutivoDay(now);
  const course = (id: string) => executive.courses.find((c) => c.id === id)?.name ?? "";
  const entrada = course("entrada");
  const fondo = course("fondo");
  const postre = course("queque");
  const price = executive.price_label.replace(/^\s*(CLP\s*)?\$?\s*/i, "");

  return (
    <main
      className={`ab-stage ab-stage--ejec ${light ? "ab-ejec--light" : "ab-ejec--dark"} ${bricolage.variable}`}
      aria-label="Menu Ejecutivo de hoy"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- full-bleed CDN hero */}
      <img className="ab-ejec__photo" src={EJEC_PHOTO} alt="" aria-hidden="true" />
      <span className="ab-ejec__scrim" aria-hidden="true" />

      <header className="ab-mast">
        <div className="ab-mast__row">
          <LogoLockup
            isotipo={56}
            wordmarkSize={34}
            wordmarkLine={32}
            subSize={10}
            gap={14}
            isotipoColor={light ? "#00311F" : "#F4EDE6"}
            festive={isFiestasPatriasWindow(now)}
            festiveGround={light ? "light" : "dark"}
            wordmarkColor={light ? "#5E230F" : "#F4EDE6"}
          />
          <span className="ab-mast__edition">{editionMark}</span>
        </div>
        <span className="ab-mast__rule" aria-hidden="true" />
      </header>

      <section className="ab-ejec__hero">
        <span className="ab-ejec__kicker">§ Menú ejecutivo · {santiagoWeekday(now)}</span>
        <span className="ab-ejec__lead">El almuerzo de hoy,</span>
        <span className="ab-ejec__price">
          <span className="ab-ejec__cur">$</span>
          {price}
        </span>
        <span className="ab-ejec__cap">Cuatro momentos · Una cuenta</span>
      </section>

      <section className="ab-ejec__panel" aria-label="Platos de hoy">
        <div className="ab-ejec__incl">
          <span className="ab-ejec__n">I.</span>
          <span>Una bebida de la barra</span>
          <span className="ab-ejec__n ab-ejec__end">Incluida</span>
        </div>

        <div className="ab-ejec__course">
          <span className="ab-ejec__lab">II. Entrada</span>
          <span className="ab-ejec__dish" style={{ fontSize: fitDish(entrada, 830, 1, 88, 52) }}>{entrada}</span>
        </div>

        <div className="ab-ejec__course">
          <span className="ab-ejec__lab">
            III. Fondo <span className="ab-ejec__k">· elige uno</span>
          </span>
          <div className="ab-ejec__opt">
            <span className="ab-ejec__mk">A</span>
            <span className="ab-ejec__dish ab-ejec__dish--fondo" style={{ fontSize: fitDish(fondo, 770, 2, 100, 56) }}>{fondo}</span>
          </div>
          <div className="ab-ejec__opt ab-ejec__opt--alt">
            <span className="ab-ejec__mk">B</span>
            <span className="ab-ejec__dish ab-ejec__dish--pro">{EJEC_PROTEICA}</span>
            <span className="ab-ejec__chip">Todos los días</span>
          </div>
        </div>

        <div className="ab-ejec__course ab-ejec__course--last">
          <span className="ab-ejec__lab">IV. Postre</span>
          <span className="ab-ejec__dish" style={{ fontSize: fitDish(postre, 830, 1, 88, 52) }}>{postre}</span>
        </div>

        <div className="ab-ejec__bar">
          <span>Servimos</span>
          <b>13:00 — 16:00</b>
          <span>Lun a vie</span>
        </div>
      </section>

      <footer className="ab-colophon ab-ejec__colophon">
        <div className="ab-colophon__row">
          <span>MAGNERE 1570 · LOCAL 105</span>
          <span>@DERIVA.COFFEE.STUDIO</span>
        </div>
      </footer>
    </main>
  );
}

async function AbiertoRotator({
  searchParams
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  await connection();
  const now = new Date();
  // QA hook: `?view=ejecutivo[-light|-dark]|manana|almuerzo|onces|noche|cerrado`
  // renders one view solid (no rotation, no time gating); `abierto` renders the
  // current stage. Read inside the Suspense boundary so the dynamic access
  // doesn't block the static shell from prerendering.
  const { view: preview } = await searchParams;
  if (preview) {
    if (preview.startsWith("ejecutivo")) {
      const theme = preview === "ejecutivo-light" ? "light" : preview === "ejecutivo-dark" ? "dark" : undefined;
      const executive = await getPublicExecutiveMenu("es-CL");
      if (executive) {
        return (
          <CrossfadeRotator
            className="ab-rotator"
            views={[{ key: preview, node: <AbiertoEjecutivo executive={executive} theme={theme} /> }]}
          />
        );
      }
    }
    const stage: Stage = (STAGES as readonly string[]).includes(preview) ? (preview as Stage) : currentStage(now);
    const menu = await getPublicMenuView({ locale: "es-CL" });
    return (
      <CrossfadeRotator
        className="ab-rotator"
        views={[{ key: preview, node: <AbiertoStage stage={stage} view={menu} now={now} /> }]}
      />
    );
  }

  // The set re-evaluates on every page refresh (KioskRefresh, 10 min):
  //   weekday open → 12:15   Abierto (mañana) ↔ Menu Ejecutivo
  //   weekday 12:15 → 16:00  Menu Ejecutivo alone (lunch takeover)
  //   otherwise              the current Abierto stage alone
  // Menu Ejecutivo is weekdays only (NOT the carta schedule, which calls Fri
  // "weekend"), and only fetched before 16:00. If the backend has no edition,
  // the stage view holds the screen instead.
  const minutes = minutesNow(now);
  const showEjecutivo = isMenuEjecutivoDay(now) && minutes < 16 * 60;
  const [executive, menu] = await Promise.all([
    showEjecutivo ? getPublicExecutiveMenu("es-CL") : Promise.resolve(null),
    getPublicMenuView({ locale: "es-CL" })
  ]);

  if (executive && minutes >= LUNCH_TAKEOVER) {
    return (
      <CrossfadeRotator
        className="ab-rotator"
        views={[{ key: "ejecutivo", node: <AbiertoEjecutivo executive={executive} /> }]}
      />
    );
  }

  const views = [
    { key: "abierto", node: <AbiertoStage stage={currentStage(now)} view={menu} now={now} />, hold: 30 }
  ];
  if (executive) views.push({ key: "ejecutivo", node: <AbiertoEjecutivo executive={executive} />, hold: 30 });
  return <CrossfadeRotator className="ab-rotator" views={views} />;
}

export default function AbiertoPage({
  searchParams
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  return (
    <>
      {/* TV display: reload every 10 minutes to move between day stages, but
          only once the page answers healthy. The inline script and <noscript>
          keep the plain reload when the client bundle is not running. */}
      <KioskRefresh mode="reload" />
      <script dangerouslySetInnerHTML={{ __html: KIOSK_BOOT_RELOAD }} />
      <noscript>
        <meta httpEquiv="refresh" content="600" />
      </noscript>
      <Suspense fallback={<main className="ab-stage" />}>
        <AbiertoRotator searchParams={searchParams} />
      </Suspense>
    </>
  );
}
