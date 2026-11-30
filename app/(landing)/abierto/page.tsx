import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { connection } from "next/server";
import { Fragment, Suspense } from "react";
import { DerivaImage } from "../../../src/components/landing/DerivaImage";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { isFiestasPatriasWindow } from "../../../src/lib/fiestas-patrias";
import { menuSections, type MenuAddons } from "../../../src/data/menu";
import { HOURS_LINES, isOpenNow } from "../../../src/lib/open-now";
import { getEditionMarkUppercase } from "../../../src/lib/edition";
import {
  getPublicExecutiveMenu,
  getPublicMenuView,
  type ExecutiveMenu,
  type PublicMenuView,
  type PublicMenuItem
} from "../../../src/api/server";
import { CrossfadeRotator } from "../../../src/components/landing/CrossfadeRotator";
import "./abierto.css";

// Menu Ejecutivo v3 dish + price face (same as the live /menu carta).
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-bricolage", display: "swap" });

export const metadata: Metadata = {
  title: { absolute: "Abierto · Deriva Coffee Studio" },
  description: "Pantalla vertical de barra — abierto hoy.",
  robots: { index: false, follow: false }
};

export const viewport: Viewport = { themeColor: "#F4EFE6" };

const ROMAN_MONTHS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

// Noche · live evening view (Deriva Dark Hours), ported from the Sábado night
// IG story but rebuilt as a live component so the masthead day is the real
// weekday — never a stale "Sábado". Runs every open evening from 16:00 until
// close, replacing the Menu Ejecutivo panel. Prices are the already-published
// Dark Hours figures.
const NOCHE = {
  photo: "https://media.derivastudio.cl/promos/fachada-noche.jpg",
  hero: "Quédate hasta el cierre.",
  sub: "Providencia se enciende de noche. La barra de Deriva, también.",
  items: [
    {
      roman: "i.",
      name: "La once",
      note: "Once Deriva · focaccia, un dulce y café",
      price: "desde $10.900"
    },
    {
      roman: "ii.",
      name: "La barra",
      note: "Cervezas heladas · coctelería de café",
      price: "2 × $5.000"
    },
    {
      roman: "iii.",
      name: "El espresso",
      note: "Espresso Tonic · Citrus Soda · ó caliente",
      price: "$4.900"
    }
  ]
} as const;

// Capitalised Spanish weekday in Chilean time — "Lunes", "Martes", … — for
// the night view's day-aware kicker.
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

function getDayLabels(now: Date) {
  const dateFmt = new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Santiago"
  });
  const parts = dateFmt.formatToParts(now);
  const weekday = parts.find((p) => p.type === "weekday")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const monthIdx = new Date(
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(now)
  ).getMonth();
  const roman = ROMAN_MONTHS[monthIdx];
  return { eyebrow: `— Hoy · ${cap(weekday)} ${day} · ${roman} —` };
}

// Canonical cafetería items + addons, sourced from src/data/menu.ts so the
// signage never drifts from the printed/digital carta.
function getCafeteriaData(): { itemNames: string[]; addons: MenuAddons[] } {
  const cafe = menuSections.find((s) => s.id === "cafeteria");
  const espresso = cafe?.subgroups?.find((g) => g.id === "espresso");
  const itemNames = espresso?.items.map((i) => i.name) ?? [];
  const espressoAddons = espresso?.addons ? [espresso.addons] : [];
  const sectionAddons = cafe?.addons
    ? Array.isArray(cafe.addons)
      ? cafe.addons
      : [cafe.addons]
    : [];
  return { itemNames, addons: [...espressoAddons, ...sectionAddons] };
}

// --- Café de autor (live, name-matched with curated fallbacks) --------------
// The public payload has no "Café de autor" grouping — resolve each signature
// by name across sections/subgroups, same as /sala. Curated fallbacks (from the
// 2026-07-13 SumUp delta) render at build time and until the backend lists them.
type AutorItem = { roman: string; name: string; price: string; description: string };

const AUTOR_RE = /espresso\s*tropical|tierra\s*&?\s*hierbas|pre.?infusi[oó]n/i;

const AUTOR_FALLBACK = {
  tropical: {
    name: "Espresso Tropical",
    price: "$4.990",
    description:
      "Syrup casero de maracuyá, tónica fría y doble espresso Etiopía. Fresco, cítrico y cafetero."
  },
  tierra: {
    name: "Tierra & Hierbas",
    price: "$5.090",
    description:
      "Café Etiopía molido con rooibos Earl Grey, terminado en pour over. Balanceado, floral y herbal."
  },
  preinfusion: {
    name: "Pre-Infusion",
    price: "$8.290",
    description:
      "Nuestra lectura del espresso martini: vodka infusionado en mate, syrup de mate y espresso de la casa."
  }
} as const;

function findItemByName(
  view: PublicMenuView | null,
  matcher: RegExp
): PublicMenuItem | undefined {
  if (!view) return undefined;
  for (const s of view.sections) {
    for (const grp of [s, ...(s.subgroups ?? [])]) {
      for (const i of grp.items ?? []) {
        if (i.available !== false && matcher.test(i.name)) return i;
      }
    }
  }
  return undefined;
}

function livePrice(item: PublicMenuItem | undefined, fallback: string): string {
  if (!item) return fallback;
  if (item.price_label) return item.price_label;
  if (typeof item.price_clp === "number") return `$${item.price_clp.toLocaleString("es-CL")}`;
  return fallback;
}

function resolveAutorItems(view: PublicMenuView | null): AutorItem[] {
  const specs = [
    { roman: "i.", key: "tropical" as const, re: /espresso\s*tropical/i },
    { roman: "ii.", key: "tierra" as const, re: /tierra\s*&?\s*hierbas/i },
    { roman: "iii.", key: "preinfusion" as const, re: /pre.?infusi[oó]n/i }
  ];
  return specs.map(({ roman, key, re }) => {
    const fb = AUTOR_FALLBACK[key];
    const live = findItemByName(view, re);
    return {
      roman,
      name: live?.name ?? fb.name,
      price: livePrice(live, fb.price),
      description: live?.description || fb.description
    };
  });
}

// Live Cafetería list for §01 — the coffee section's item names (Autor items
// excluded, they're featured above), capped at 7. Falls back to the static
// menu.ts espresso subgroup when the backend is unreachable (build-time).
function resolveCafeteriaNames(view: PublicMenuView | null): string[] {
  const fallback = getCafeteriaData().itemNames;
  if (!view) return fallback;
  const coffee = view.sections.find((s) =>
    /cafeter|espresso|barra/i.test(`${s.id} ${s.title}`)
  );
  if (!coffee) return fallback;
  const names: string[] = [];
  for (const grp of [coffee, ...(coffee.subgroups ?? [])]) {
    for (const i of grp.items ?? []) {
      if (i.available !== false && !AUTOR_RE.test(i.name)) names.push(i.name);
    }
  }
  return names.length ? names.slice(0, 7) : fallback;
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

// Promo · Desayuno campesino · de a dos. A centered photo broadside that reuses
// the .ab-stage skeleton (masthead + colophon) with a single green moment on the
// price. Runs in the breakfast slot (open → 13:00) every day. The eyebrow is the
// live edition mark — same as the splash — so it never goes stale.
async function AbiertoPromo() {
  await connection();
  const now = new Date();
  const labels = getDayLabels(now);
  const editionMark = getEditionMarkUppercase(now);
  return (
    <main className="ab-stage ab-stage--promo" aria-label="Promo · Desayuno campesino">
      <header className="ab-mast">
        <div className="ab-mast__row">
          <LogoLockup
            isotipo={56}
            wordmarkSize={34}
            wordmarkLine={32}
            subSize={10}
            gap={14}
            isotipoColor="#241B14"
            festive={isFiestasPatriasWindow(now)}
            wordmarkColor="#241B14"
          />
          <span className="ab-mast__edition">{editionMark}</span>
        </div>
        <span className="ab-mast__rule" aria-hidden="true" />
      </header>

      <div className="ab-promo__eyebrow">{labels.eyebrow}</div>

      <div className="ab-promo__hero">
        <img
          src="https://media.derivastudio.cl/promos/desayuno-campesino.jpg"
          alt="Dos desayunos campesinos sobre la mesa"
          width={1600}
          height={1600}
          decoding="async"
        />
      </div>

      <div className="ab-promo__stack">
        <span className="ab-promo__mark">§ 01 · Desayuno</span>
        <h1 className="ab-promo__headline">Desayuno campesino · de a dos.</h1>
        <p className="ab-promo__sub">— para compartir entre dos —</p>
        <div className="ab-promo__price">
          <span className="ab-promo__price-label">Promo</span>
          <span className="ab-promo__price-amount">$ 14.500</span>
        </div>
      </div>

      <footer className="ab-colophon">
        <span className="ab-colophon__rule" aria-hidden="true" />
        <div className="ab-colophon__row">
          <span>MAGNERE 1570 · LOCAL 105</span>
          <span>@DERIVA.COFFEE.STUDIO</span>
          <span>DERIVASTUDIO.CL</span>
        </div>
      </footer>
    </main>
  );
}

async function AbiertoDisplay() {
  await connection();
  const now = new Date();
  const labels = getDayLabels(now);
  const editionMark = getEditionMarkUppercase(now);
  const open = isOpenNow(now);
  const cafeteria = getCafeteriaData();
  const view = await getPublicMenuView({ locale: "es-CL" });
  const autor = resolveAutorItems(view);
  const cafeteriaNames = resolveCafeteriaNames(view);
  const bagel = findItemByName(view, /bagel\s*churrasco/i);
  const bagelName = bagel?.name ?? "Bagel Churrasco";
  // Menu Ejecutivo runs weekdays 13:00–16:00. Announce it on the splash
  // only while the window is still ahead (hide once 16:00 passes so the
  // strip never advertises a closed service).
  const santiagoHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Santiago",
      hour: "2-digit",
      hour12: false
    }).format(now)
  );
  const showEjecutivo = isMenuEjecutivoDay(now) && santiagoHour < 16;
  const executive = showEjecutivo ? await getPublicExecutiveMenu("es-CL") : null;

  return (
    <main className="ab-stage" aria-label="Pantalla abierto">
      {/* Masthead */}
      <header className="ab-mast">
        <div className="ab-mast__row">
          <LogoLockup
            isotipo={56}
            wordmarkSize={34}
            wordmarkLine={32}
            subSize={10}
            gap={14}
            isotipoColor="#241B14"
            festive={isFiestasPatriasWindow(now)}
            wordmarkColor="#241B14"
          />
          <span className="ab-mast__edition">{editionMark}</span>
        </div>
        <span className="ab-mast__rule" aria-hidden="true" />
      </header>

      {/* Hero — asymmetric Abierto./Cerrado. + Latte medallion */}
      <section className="ab-hero">
        <div className="ab-hero__type">
          <div className="ab-hero__eyebrow">{labels.eyebrow}</div>
          <h1 className="ab-hero__word">
            {open ? "Abierto" : "Cerrado"}
            <span className="ab-hero__word-period">.</span>
          </h1>
          <p className="ab-hero__manifesto">
            {open
              ? "Café de especialidad, barra de autor, un rato a la deriva."
              : "Volvemos mañana. Te esperamos a la deriva."}
          </p>
        </div>
        <div className="ab-feature">
          <div className="ab-feature__med">
            <DerivaImage
              slug="espresso-tropical"
              alt="Espresso Tropical servido frío"
              sizes="340px"
              priority
            />
          </div>
          <div className="ab-feature__cap">
            <span className="ab-feature__num">№ 01 · CAFÉ DE AUTOR</span>
            <span className="ab-feature__name">{autor[0].name}</span>
          </div>
        </div>
      </section>

      {/* Hours band — canonical schedule from src/lib/open-now.ts */}
      <div className="ab-hours">
        <span className="ab-hours__label">HORARIO</span>
        {HOURS_LINES.map((line, i) => (
          <Fragment key={line}>
            <span>{line}</span>
            {i < HOURS_LINES.length - 1 ? (
              <span className="ab-hours__sep">·</span>
            ) : null}
          </Fragment>
        ))}
      </div>

      {/* Menu Ejecutivo strip — only while today's window is still open */}
      {executive ? (
        <div className="ab-ejec-strip" aria-label="Menu Ejecutivo hoy">
          <span className="ab-ejec-strip__dash" aria-hidden="true">—</span>
          <span className="ab-ejec-strip__eyebrow">Hoy</span>
          <span className="ab-ejec-strip__sep">·</span>
          <span className="ab-ejec-strip__title">Menu Ejecutivo</span>
          <span className="ab-ejec-strip__sep">·</span>
          <span className="ab-ejec-strip__window">13:00 — 16:00</span>
          <span className="ab-ejec-strip__sep">·</span>
          <span className="ab-ejec-strip__price">{executive.price_label}</span>
          <span className="ab-ejec-strip__dash" aria-hidden="true">—</span>
        </div>
      ) : null}

      {/* § Café de autor — the new signature line (live, name-matched) */}
      <section className="ab-autor" aria-label="Café de autor">
        <div className="ab-autor__head">
          <span className="ab-autor__section">§ 00</span>
          <span className="ab-autor__title">Café de autor</span>
          <span className="ab-autor__caption">lo nuevo de la barra</span>
        </div>
        <ul className="ab-autor__list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {autor.map((a) => (
            <li key={a.roman} className="ab-autor__row">
              <span className="ab-autor__num">{a.roman}</span>
              <div className="ab-autor__body">
                <div className="ab-autor__line">
                  <span className="ab-autor__name">{a.name}</span>
                  <span className="ab-autor__price">{a.price}</span>
                </div>
                <span className="ab-autor__desc">{a.description}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* Destacados — Tierra & Hierbas (autor) + the new Bagel */}
      <section className="ab-trio ab-trio--pair" aria-label="Destacados">
        <article className="ab-med">
          <div className="ab-med__circle">
            <DerivaImage slug="filtrado" alt="Tierra & Hierbas, café e infusión" sizes="280px" />
          </div>
          <div className="ab-med__cap">
            <span className="ab-med__num">№ 02 · FILTRADO DE AUTOR</span>
            <span className="ab-med__name">{autor[1].name}</span>
            <span className="ab-med__note">café Etiopía · rooibos · pour over</span>
          </div>
        </article>
        <article className="ab-med">
          <div className="ab-med__circle">
            <DerivaImage slug="bagel-churrasco" alt="Bagel Churrasco Italiano" sizes="280px" />
          </div>
          <div className="ab-med__cap">
            <span className="ab-med__num">№ 03 · A LA MESA</span>
            <span className="ab-med__name">{bagelName}</span>
            <span className="ab-med__note">churrasco, palta, tomate, mayo de la casa</span>
          </div>
        </article>
      </section>

      {/* Especialidad: Cafetería (canonical items) + Acompaña (canonical addons) */}
      <section className="ab-esp" aria-label="Cafetería y acompañamientos">
        <div className="ab-esp__col">
          <div className="ab-esp__head">
            <div className="ab-esp__head-left">
              <span className="ab-esp__section">§ 01</span>
              <span className="ab-esp__title">Cafetería</span>
            </div>
            <span className="ab-esp__caption">de la barra</span>
          </div>
          <ul className="ab-esp__list" style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {cafeteriaNames.map((name) => (
              <li key={name} className="ab-esp__item">{name}</li>
            ))}
          </ul>
        </div>

        <span className="ab-esp__divider" aria-hidden="true" />

        <div className="ab-esp__col">
          <div className="ab-esp__head">
            <div className="ab-esp__head-left">
              <span className="ab-esp__section">§ 02</span>
              <span className="ab-esp__title">Acompaña</span>
            </div>
            <span className="ab-esp__caption">para tu café</span>
          </div>
          <div className="ab-esp__list-origins">
            {cafeteria.addons.map((addon) => (
              <div key={addon.label} className="ab-esp__origin">
                <span className="ab-esp__origin-name">{addon.label}</span>
                <span className="ab-esp__origin-notes">{addon.chips.join(" · ")}</span>
              </div>
            ))}
            <span className="ab-esp__foot">— pregunta al barista —</span>
          </div>
        </div>
      </section>

      <span className="ab-spacer" aria-hidden="true" />

      {/* Pull quote */}
      <section className="ab-quote" aria-label="En esta edición">
        <div className="ab-quote__rule">
          <span className="ab-quote__rule-line" />
          <span className="ab-quote__edition">— EN ESTA EDICIÓN —</span>
          <span className="ab-quote__rule-line" />
        </div>
        <p className="ab-quote__body">«Pasa, pide, quédate. La carta cambia con la hornada del día.»</p>
        <div className="ab-quote__sign">
          <span className="ab-quote__sign-line" />
          <span className="ab-quote__sign-text">DESDE 2026 · PROVIDENCIA</span>
          <span className="ab-quote__sign-line" />
        </div>
      </section>

      {/* Colophon */}
      <footer className="ab-colophon">
        <span className="ab-colophon__rule" aria-hidden="true" />
        <div className="ab-colophon__row">
          <span>MAGNERE 1570 · LOCAL 105</span>
          <span>@DERIVA.COFFEE.STUDIO</span>
          <span>DERIVASTUDIO.CL</span>
        </div>
      </footer>
    </main>
  );
}

// Noche · live evening view. The storefront-at-night photo runs full-bleed
// under a dark scrim (the brand lives in the lit sign, so no lockup needed);
// cream editorial chrome overlays it. Rebuilt from the baked "Sábado" PNG as
// a live view so the masthead day is the real weekday — correct any night.
async function AbiertoNoche() {
  await connection();
  const now = new Date();
  const weekday = santiagoWeekday(now);
  return (
    <main
      className="ab-stage ab-stage--noche"
      aria-label="La tarde en Deriva — hasta el cierre"
      style={{
        backgroundImage: `linear-gradient(180deg, rgba(18,11,6,0.42) 0%, rgba(18,11,6,0.58) 34%, rgba(18,11,6,0.86) 68%, rgba(18,11,6,0.97) 100%), url(${NOCHE.photo})`
      }}
    >
      <header className="ab-noche-mast">
        <div className="ab-noche-mast__place">
          <span className="ab-noche-mast__day">{weekday}</span>
          <span className="ab-noche-mast__loc">Providencia</span>
        </div>
        <span className="ab-noche-mast__ed">Edición de la tarde</span>
      </header>

      <span className="ab-noche-spacer" aria-hidden="true" />

      <div className="ab-noche-view">
        <span className="ab-noche-kicker">§ La tarde en Deriva</span>
        <h1 className="ab-noche-hero">{NOCHE.hero}</h1>
        <p className="ab-noche-sub">{NOCHE.sub}</p>

        <ul className="ab-noche-list">
          {NOCHE.items.map((it) => (
            <li key={it.roman} className="ab-noche-row">
              <span className="ab-noche-row__num">{it.roman}</span>
              <span className="ab-noche-row__body">
                <span className="ab-noche-row__name">{it.name}</span>
                <span className="ab-noche-row__note">{it.note}</span>
              </span>
              <span className="ab-noche-row__price">{it.price}</span>
            </li>
          ))}
        </ul>
      </div>

      <footer className="ab-noche-foot">
        <div className="ab-noche-foot__col">
          <span>Magnere 1570 · Local 105</span>
          <span>Providencia · Santiago</span>
        </div>
        <div className="ab-noche-foot__col ab-noche-foot__col--right">
          <span>@deriva.coffee.studio</span>
          <span>Hoy hasta las 21 h</span>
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
  // QA hook: `?view=abierto|ejecutivo[-light|-dark]|promo|noche` renders one view solid (no
  // rotation, no time gating) so a panel can be checked any time of day.
  // Read inside the Suspense boundary so the dynamic access doesn't block
  // the static shell from prerendering.
  const { view: preview } = await searchParams;
  if (preview) {
    // `ejecutivo-light` / `ejecutivo-dark` force an edition; plain `ejecutivo`
    // follows the weekday rotation.
    const isEjec = preview.startsWith("ejecutivo");
    const theme = preview === "ejecutivo-light" ? "light" : preview === "ejecutivo-dark" ? "dark" : undefined;
    const executive = isEjec ? await getPublicExecutiveMenu("es-CL") : null;
    const node =
      isEjec && executive ? <AbiertoEjecutivo executive={executive} theme={theme} /> :
      preview === "promo" ? <AbiertoPromo /> :
      preview === "noche" ? <AbiertoNoche /> :
      <AbiertoDisplay />;
    return <CrossfadeRotator className="ab-rotator" views={[{ key: preview, node }]} />;
  }
  // The rotation set is time- and weekday-dependent. The page meta-refresh
  // re-evaluates within 10 minutes, and CrossfadeRotator generates keyframes
  // for whatever count is active.
  const now = new Date();
  const santiagoHour = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "America/Santiago",
      hour: "2-digit",
      hour12: false
    }).format(now)
  );
  // The set is composed additively from independent time gates so a slot can
  // coexist with another (e.g. the breakfast promo runs alongside the Menu
  // Ejecutivo on weekday mornings). The Abierto splash always anchors the loop.
  //
  // Breakfast promo (Desayuno campesino, 30s): mornings every day, open → 13:00.
  const showCampesino = isOpenNow(now) && santiagoHour < 13;
  // Menu Ejecutivo (30s): weekday lunch until 16:00 — advertises ahead of +
  // during service. NOT the carta schedule (which calls Fri "weekend").
  const showEjecutivo = isMenuEjecutivoDay(now) && santiagoHour < 16;
  const executive = showEjecutivo ? await getPublicExecutiveMenu("es-CL") : null;
  // Noche (45s): 16:00 until close. Gated on open hours so it never runs on
  // Sunday (closed) or after the 21:00 close. Mutually exclusive with the
  // morning gates above (≥16 vs <13/<16), so it never stacks with them.
  const showNoche = santiagoHour >= 16 && isOpenNow(now);

  const views = [{ key: "abierto", node: <AbiertoDisplay />, hold: 20 }];
  if (showCampesino) views.push({ key: "promo", node: <AbiertoPromo />, hold: 30 });
  if (executive) views.push({ key: "ejecutivo", node: <AbiertoEjecutivo executive={executive} />, hold: 30 });
  if (showNoche) views.push({ key: "noche", node: <AbiertoNoche />, hold: 45 });

  return <CrossfadeRotator className="ab-rotator" views={views} />;
}

export default function AbiertoPage({
  searchParams
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  return (
    <>
      {/* TV display: reload every 10 minutes to refresh date + edition number. */}
      <meta httpEquiv="refresh" content="600" />
      <Suspense fallback={<main className="ab-stage" />}>
        <AbiertoRotator searchParams={searchParams} />
      </Suspense>
    </>
  );
}
