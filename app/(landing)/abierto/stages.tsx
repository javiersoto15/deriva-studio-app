// /abierto · day-stage "Abierto" view (2026-11-30).
//
// The outside TV's coffee-shop page is a hook for people walking past, so it
// shows what can be ordered *right now*, chosen from the live backend menu:
//
//   mañana    open → 12:15 (Sáb → 13:00)   E · one full-bleed hero + list
//   almuerzo  Sáb 13:00 → 16:00            E · one full-bleed hero + list
//             (weekdays 12:15–16:00 the rotator shows the Menu Ejecutivo instead)
//   onces     16:00 → 18:00                D · three arch-framed photos + strip
//   noche     18:00 → close                F · the room + three text columns
//   cerrado   closed (Sunday / after hours) F · the room + "Volvemos …"
//
// Photo rule: a photo slot only takes an item whose photo belongs to it —
// the backend `image_url`, corrected by PHOTO_FIXES. Items without a photo
// appear only in the typographic lists. Ranking: highlight_rank (admin
// "Recomendados"), then signature, then menu order. Paper: Signage page,
// "Abierto · Etapa 1–4".
import { Bricolage_Grotesque } from "next/font/google";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { isFiestasPatriasWindow } from "../../../src/lib/fiestas-patrias";
import { isOpenNow } from "../../../src/lib/open-now";
import type { PublicMenuItem, PublicMenuView } from "../../../src/api/server";
import { SignagePhoto } from "../../../src/components/landing/SignagePhoto";
import desayunoAvif from "./photos/desayuno-campesino.avif";
import fachadaAvif from "./photos/fachada-noche.avif";

// Dish + price face shared with the Menu Ejecutivo view (the live /menu font).
export const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-bricolage",
  display: "swap"
});

export type Stage = "manana" | "almuerzo" | "onces" | "noche" | "cerrado";
export const STAGES: readonly Stage[] = ["manana", "almuerzo", "onces", "noche", "cerrado"];

const TZ = "America/Santiago";
const LUNCH_TAKEOVER = 12 * 60 + 15; // weekday Menu Ejecutivo takes over
const ONCES_FROM = 16 * 60;
const NOCHE_FROM = 18 * 60;

export function santiagoClock(now: Date): { wd: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  return { wd: get("weekday"), minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")) };
}

export function isWeekday(now: Date): boolean {
  const { wd } = santiagoClock(now);
  return wd !== "Sat" && wd !== "Sun";
}

export function minutesNow(now: Date): number {
  return santiagoClock(now).minutes;
}

export function currentStage(now: Date): Stage {
  if (!isOpenNow(now)) return "cerrado";
  const { wd, minutes } = santiagoClock(now);
  const morningEnd = wd === "Sat" ? 13 * 60 : LUNCH_TAKEOVER;
  if (minutes < morningEnd) return "manana";
  if (minutes < ONCES_FROM) return "almuerzo";
  if (minutes < NOCHE_FROM) return "onces";
  return "noche";
}

export { LUNCH_TAKEOVER };

// ---------------------------------------------------------------------------
// Menu data → stage content
// ---------------------------------------------------------------------------

const MENU = "https://media.derivastudio.cl/menu";
const BREAKFAST_PHOTO = "https://media.derivastudio.cl/promos/desayuno-campesino.jpg";
const ROOM_PHOTO = "https://media.derivastudio.cl/promos/fachada-noche.jpg";

// Small committed copies of the photos fixed in this file, by original URL. The
// storefront copy is cropped to the centre band the room layout shows.
const SMALL_PHOTOS: Record<string, string | undefined> = {
  [BREAKFAST_PHOTO]: desayunoAvif.src,
  [ROOM_PHOTO]: fachadaAvif.src
};

// Temporary photo corrections until the admin data is fixed. `null` removes a
// photo that shows a different item; a URL lends a CDN photo of that exact
// item to one the backend has no photo for.
const PHOTO_FIXES: Array<[RegExp, string | null]> = [
  [/pie de frambuesa/i, null], // backend points at the lemon-pie photo
  [/pie de lim[oó]n/i, `${MENU}/item-pie-limon.jpg`],
  [/brunch deriva/i, "https://media.derivastudio.cl/v2/brunch-1920.jpg"],
  [/desayuno campesino/i, BREAKFAST_PHOTO]
];

type Entry = { group: string; order: number; item: PublicMenuItem };
type Pick = { name: string; price: string; photo?: string; tag: string };

function photoOf(item: PublicMenuItem): string | undefined {
  for (const [re, url] of PHOTO_FIXES) if (re.test(item.name)) return url ?? undefined;
  return item.image_url || undefined;
}

function priceOf(item: PublicMenuItem): string {
  if (item.price_label) return item.price_label;
  if (typeof item.price_clp === "number") return `$${item.price_clp.toLocaleString("es-CL")}`;
  return "";
}

function flatten(view: PublicMenuView | null): Entry[] {
  const out: Entry[] = [];
  let order = 0;
  for (const s of view?.sections ?? []) {
    for (const i of s.items ?? []) out.push({ group: s.id, order: order++, item: i });
    for (const g of s.subgroups ?? []) {
      for (const i of g.items ?? []) out.push({ group: g.id, order: order++, item: i });
    }
  }
  return out.filter((e) => e.item.available !== false && priceOf(e.item));
}

const rankOf = (i: PublicMenuItem) =>
  (i as PublicMenuItem & { highlight_rank?: number }).highlight_rank ?? 99;

function pick(
  pool: Entry[],
  groups: RegExp,
  n: number,
  tag: string,
  used: Set<string>,
  opts: { photo?: boolean; prefer?: (i: PublicMenuItem) => boolean } = {}
): Pick[] {
  const rows = pool
    .filter((e) => groups.test(e.group) && !used.has(e.item.name))
    .filter((e) => !opts.photo || photoOf(e.item))
    .sort(
      (a, b) =>
        Number(opts.prefer?.(b.item) ?? 0) - Number(opts.prefer?.(a.item) ?? 0) ||
        rankOf(a.item) - rankOf(b.item) ||
        Number(b.item.signature ?? 0) - Number(a.item.signature ?? 0) ||
        a.order - b.order
    )
    .slice(0, n);
  rows.forEach((e) => used.add(e.item.name));
  return rows.map((e) => ({ name: e.item.name, price: priceOf(e.item), photo: photoOf(e.item), tag }));
}

const G = {
  autor: /^cafes-autor$/,
  filtrado: /^filtrados$/,
  frio: /^(frias|espresso)$/,
  desayuno: /^desayunos/,
  cocina: /^(focaccias|tostadas-francesas|ensaladas|bagels|croissants)$/,
  onces: /^onces$/,
  dulce: /^(pies-tortas|queques-brownies-alfajores|pasteleria)$/,
  barra: /^cervezas-cocteles$/
};
const isCocktail = (i: PublicMenuItem) => (i.tags ?? []).some((t) => /c[oó]ctel/i.test(t));

// ---------------------------------------------------------------------------
// Shared chrome
// ---------------------------------------------------------------------------

function dateLabel(now: Date): string {
  const parts = new Intl.DateTimeFormat("es-CL", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long"
  }).formatToParts(now);
  const v = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return `${cap(v("weekday"))} · ${v("day")} ${cap(v("month"))}`;
}

// Largest size ≤ max that keeps `text` within `lines` lines of `width` px
// (Bricolage 700–800 ≈ 0.52em per glyph). Server-side, no JS on the kiosk.
function fit(text: string, width: number, lines: number, max: number, min: number): number {
  const ideal = Math.floor((width * lines) / (Math.max(text.length, 1) * 0.52));
  return Math.max(min, Math.min(max, ideal));
}

function Lockup({ dark, now }: { dark: boolean; now: Date }) {
  return (
    <LogoLockup
      isotipo={56}
      wordmarkSize={34}
      wordmarkLine={32}
      subSize={10}
      gap={14}
      isotipoColor={dark ? "#F4EDE6" : "#00311F"}
      wordmarkColor={dark ? "#F4EDE6" : "#5E230F"}
      festive={isFiestasPatriasWindow(now)}
      festiveGround={dark ? "dark" : "light"}
    />
  );
}

function Mast({ dark, now }: { dark: boolean; now: Date }) {
  return (
    <header className="ab-s__mast">
      <Lockup dark={dark} now={now} />
      <span className="ab-s__date">{dateLabel(now)}</span>
    </header>
  );
}

function Foot() {
  return (
    <footer className="ab-s__foot">
      <div className="ab-s__bar">
        <span>Lun–Vie 08–21 · Sáb 10–21</span>
        <span>Dom cerrado</span>
      </div>
      <div className="ab-s__colo">
        <span>MAGNERE 1570 · LOCAL 105</span>
        <span>@DERIVA.COFFEE.STUDIO</span>
      </div>
    </footer>
  );
}

const OPEN_KICKER = "● Abierto hasta las 21:00";

// ---------------------------------------------------------------------------
// Layouts
// ---------------------------------------------------------------------------

function HeroLayout({
  now, kicker, heroLabel, hero, listTitle, rows
}: {
  now: Date; kicker: string; heroLabel: string; hero: Pick; listTitle: string; rows: Pick[];
}) {
  return (
    <main className={`ab-stage ab-s ab-s--hero ${bricolage.variable}`} aria-label="Abierto · ahora en Deriva">
      <section className="ab-s__hero">
        {hero.photo ? <SignagePhoto className="ab-s__hero-photo" src={hero.photo} avif={SMALL_PHOTOS[hero.photo]} /> : null}
        <span className="ab-s__hero-scrim" aria-hidden="true" />
        <div className="ab-s__hero-top">
          <Lockup dark now={now} />
          <span className="ab-s__hero-kicker">{kicker}</span>
        </div>
        <div className="ab-s__hero-bot">
          <div className="ab-s__hero-copy">
            <span className="ab-s__hero-label">{heroLabel}</span>
            <span className="ab-s__hero-name" style={{ fontSize: fit(hero.name, 600, 2, 96, 64) }}>
              {hero.name}
            </span>
          </div>
          <span className="ab-s__hero-price">{hero.price}</span>
        </div>
      </section>

      <section className="ab-s__list">
        <span className="ab-s__list-title">{listTitle}</span>
        <ul className="ab-s__rows">
          {rows.map((r) => (
            <li key={r.name} className="ab-s__row">
              <span className="ab-s__row-tag">{r.tag}</span>
              <span className="ab-s__row-name" style={{ fontSize: fit(r.name, 560, 1, 44, 30) }}>
                {r.name}
              </span>
              <span className="ab-s__row-price">{r.price}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="ab-s__pad">
        <Foot />
      </div>
    </main>
  );
}

function ArchLayout({
  now, headline, sub, arches, stripTitle, strip
}: {
  now: Date; headline: string; sub: string; arches: Pick[]; stripTitle: string; strip: Pick[];
}) {
  return (
    <main className={`ab-stage ab-s ab-s--arch ${bricolage.variable}`} aria-label="Abierto · ahora en Deriva">
      <Mast dark={false} now={now} />
      <section className="ab-s__hook ab-s__hook--center">
        <span className="ab-s__kicker">{OPEN_KICKER}</span>
        <span className="ab-s__headline" style={{ fontSize: fit(headline, 968, 1, 150, 110) }}>
          {headline}
        </span>
        <span className="ab-s__sub">{sub}</span>
      </section>
      <section className="ab-s__arches">
        {arches.map((a) => (
          <article key={a.name} className="ab-s__arch">
            {/* eslint-disable-next-line @next/next/no-img-element -- CDN menu photo */}
            <img className="ab-s__arch-img" src={a.photo} alt={a.name} />
            <span className="ab-s__arch-tag">{a.tag}</span>
            <span className="ab-s__arch-name" style={{ fontSize: fit(a.name, 296, 2, 42, 30) }}>
              {a.name}
            </span>
            <span className="ab-s__arch-price">{a.price}</span>
          </article>
        ))}
      </section>
      {strip.length ? (
        <section className="ab-s__strip">
          <span className="ab-s__strip-title">— {stripTitle} —</span>
          <div className="ab-s__strip-row">
            {strip.map((s) => (
              <div key={s.name} className="ab-s__strip-item">
                <span className="ab-s__strip-name">{s.name}</span>
                <span className="ab-s__strip-price">{s.price}</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <Foot />
    </main>
  );
}

function RoomLayout({
  now, kicker, headline, columns
}: {
  now: Date; kicker: string; headline: [string, string]; columns: Array<{ title: string; rows: Pick[] }>;
}) {
  return (
    <main className={`ab-stage ab-s ab-s--room ${bricolage.variable}`} aria-label="Abierto · ahora en Deriva">
      <div className="ab-s__pad ab-s__pad--top">
        <Mast dark now={now} />
      </div>
      <section className="ab-s__hook ab-s__pad">
        <span className="ab-s__kicker">{kicker}</span>
        <span
          className="ab-s__headline ab-s__headline--room"
          style={{ fontSize: fit(headline[0].length > headline[1].length ? headline[0] : headline[1], 700, 1, 128, 76) }}
        >
          {headline[0]}
          <br />
          {headline[1]}
        </span>
      </section>
      <SignagePhoto className="ab-s__room" src={ROOM_PHOTO} avif={SMALL_PHOTOS[ROOM_PHOTO]} />
      <section className="ab-s__cols ab-s__pad">
        {columns.map((c) => (
          <div key={c.title} className="ab-s__col">
            <span className="ab-s__col-title">{c.title}</span>
            {c.rows.map((r) => (
              <div key={r.name} className="ab-s__col-row">
                <span className="ab-s__col-name" style={{ fontSize: fit(r.name, 296, 2, 36, 28) }}>
                  {r.name}
                </span>
                <span className="ab-s__col-price">{r.price}</span>
              </div>
            ))}
          </div>
        ))}
      </section>
      <div className="ab-s__pad">
        <Foot />
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Stage → layout + content
// ---------------------------------------------------------------------------

function reopenLine(now: Date): string {
  const { wd, minutes } = santiagoClock(now);
  if (wd === "Sun" || (wd === "Sat" && minutes >= 21 * 60)) return "Volvemos el lunes.";
  const opening = wd === "Sat" ? 10 * 60 : 8 * 60;
  return minutes < opening ? "Abrimos pronto." : "Volvemos mañana.";
}

export function AbiertoStage({ stage, view, now }: { stage: Stage; view: PublicMenuView | null; now: Date }) {
  const pool = flatten(view);
  const used = new Set<string>();

  if (stage === "manana" || stage === "almuerzo") {
    const morning = stage === "manana";
    const hero =
      pick(pool, morning ? G.desayuno : G.cocina, 1, "", used, { photo: true })[0] ??
      pick(pool, G.autor, 1, "", used, { photo: true })[0];
    const rows = morning
      ? [
          ...pick(pool, G.desayuno, 2, "Desayuno", used),
          ...pick(pool, G.autor, 2, "Café de autor", used),
          ...pick(pool, G.filtrado, 1, "Filtrado", used)
        ]
      : [
          ...pick(pool, G.cocina, 3, "Cocina", used),
          ...pick(pool, G.autor, 1, "Café de autor", used),
          ...pick(pool, G.filtrado, 1, "Filtrado", used)
        ];
    if (hero) {
      return (
        <HeroLayout
          now={now}
          kicker={morning ? "● Desayunos hasta las 13:00" : OPEN_KICKER}
          heroLabel={morning ? "Desayuno · el favorito" : "Cocina · hoy en la mesa"}
          hero={hero}
          listTitle={morning ? "También para desayunar" : "Y adentro, hay más."}
          rows={rows}
        />
      );
    }
  }

  if (stage === "onces") {
    const arches = [
      ...pick(pool, G.autor, 1, "Café de autor", used, { photo: true }),
      ...pick(pool, G.frio, 1, "Café frío", used, { photo: true }),
      ...pick(pool, G.dulce, 1, "Pastelería", used, { photo: true })
    ];
    while (arches.length < 3) {
      const extra = pick(pool, G.autor, 1, "Café de autor", used, { photo: true })[0];
      if (!extra) break;
      arches.push(extra);
    }
    if (arches.length === 3) {
      return (
        <ArchLayout
          now={now}
          headline="Hora de onces."
          sub="Café de autor, algo dulce y algo salado."
          arches={arches}
          stripTitle="Para la once"
          strip={[...pick(pool, G.onces, 2, "Onces", used), ...pick(pool, G.dulce, 1, "Pastelería", used)]}
        />
      );
    }
  }

  const closed = stage === "cerrado";
  return (
    <RoomLayout
      now={now}
      kicker={closed ? "● Cerrado por hoy" : OPEN_KICKER}
      headline={closed ? ["Cerrado.", reopenLine(now)] : ["La barra", "está abierta."]}
      columns={
        closed
          ? [
              { title: "Café de autor", rows: pick(pool, G.autor, 3, "", used) },
              { title: "Desayunos", rows: pick(pool, G.desayuno, 3, "", used) },
              { title: "Onces", rows: pick(pool, G.onces, 3, "", used) }
            ]
          : [
              { title: "Barra", rows: pick(pool, G.barra, 3, "", used, { prefer: isCocktail }) },
              { title: "Café de autor", rows: pick(pool, G.autor, 3, "", used) },
              { title: "Cocina", rows: pick(pool, G.cocina, 3, "", used, { photo: true }) }
            ]
      }
    />
  );
}
