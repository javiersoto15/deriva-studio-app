import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import Image from "next/image";
import {
  menuSections,
  type MenuItem,
  type MenuSection as MenuSectionType,
  type MenuSubgroup,
  type MenuAddons,
  type Schedule
} from "../../../src/data/menu";
import {
  getCurrentSchedule,
  isClosedToday,
  matchesSchedule
} from "../../../src/data/menu-schedule";
import { getMenuEjecutivoDateLabel } from "../../../src/data/menu-ejecutivo";
import { getPublicExecutiveMenu, type ExecutiveMenu } from "../../../src/api/server";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { isFiestasPatriasWindow } from "../../../src/lib/fiestas-patrias";
import { getEditionMark } from "../../../src/lib/edition";
import "./menu-display.css";

export const metadata: Metadata = {
  title: "Carta · Display",
  description: "Carta del día — pantalla de barra.",
  robots: { index: false, follow: false }
};

export const viewport: Viewport = { themeColor: "#F4EFE6" };

// LiveMenuDisplay calls connection() to render per request, so the page
// always reflects the current schedule + Menu Ejecutivo date. The shop
// browser keeps the tab open; rendering happens server-side each load.

// Section layout for signage: left/right columns mirror Paper artboards
// 74K-0 (weekend) and 7D0-0 (weekday). New sections added to menu.ts will
// fall through to the right column unless explicitly listed here.
const LEFT_SECTIONS = ["cafeteria", "croissants", "baguettes", "tostadas", "focaccias"] as const;

// Dense Pastelería renders as a 2-col inner grid; everything else uses the
// standard name·meta·price row treatment.
const DENSE_PASTRY_ID = "pasteleria";

function filterItems(
  items: readonly MenuItem[] | undefined,
  current: Schedule
): MenuItem[] {
  if (!items) return [];
  return items.filter(
    (it) =>
      matchesSchedule(current, it.schedule) &&
      !it.unavailable
  );
}

function filterSubgroups(
  subgroups: readonly MenuSubgroup[] | undefined,
  current: Schedule
): MenuSubgroup[] {
  if (!subgroups) return [];
  return subgroups
    .filter((g) => matchesSchedule(current, g.schedule))
    .map((g) => ({ ...g, items: filterItems(g.items, current) }))
    .filter((g) => g.items.length > 0);
}

function Row({ item }: { item: MenuItem }) {
  // Description doubles as meta when there's no `meta` field — keeps the row
  // single-line, which is what the signage needs at this density.
  const subline = item.meta ?? item.description.split(".")[0];
  const isMeta = !!item.meta;
  return (
    <div className="md-row">
      <span className="md-row__name">{item.name}</span>
      <span className={isMeta ? "md-row__meta" : "md-row__desc"}>{subline}</span>
    </div>
  );
}

function PastryRow({ item }: { item: MenuItem }) {
  return (
    <div className="md-pastry__row">
      <span className="md-pastry__name">{item.name}</span>
    </div>
  );
}

function Addons({ addons }: { addons: MenuAddons | MenuAddons[] }) {
  const list = Array.isArray(addons) ? addons : [addons];
  return (
    <>
      {list.map((a, i) => (
        <div className="md-addon" key={`${a.label}-${i}`}>
          <span className="md-addon__label">{a.label}</span>
          <span className="md-addon__chips">{a.chips.join(" · ")}</span>
        </div>
      ))}
    </>
  );
}

function SectionBlock({
  section,
  current
}: {
  section: MenuSectionType;
  current: Schedule;
}) {
  const subgroups = filterSubgroups(section.subgroups, current);
  const items = filterItems(section.items, current);
  // Addons-only doesn't justify a section block on signage — drop entirely.
  if (items.length === 0 && subgroups.length === 0) return null;

  // Pastelería dense list: flatten all subgroups into a 2-col grid per
  // subgroup label. Cap each subgroup to a handful of items and tell the
  // customer to ask at the vitrina for the full selection — signage was
  // overflowing the 1920px stage with the full list.
  if (section.id === DENSE_PASTRY_ID) {
    return (
      <div className="md-sec">
        <SectionHead section={section} />
        {subgroups.map((g) => (
          <PastryGroup key={g.id} group={g} />
        ))}
        <span className="md-pastry__more">
          — pregunta en vitrina por la selección completa —
        </span>
      </div>
    );
  }

  return (
    <div className="md-sec">
      <SectionHead section={section} />
      {items.length > 0 ? (
        <div className="md-sub" style={{ paddingTop: 4 }}>
          {items.map((it) => (
            <Row key={it.id} item={it} />
          ))}
        </div>
      ) : null}
      {subgroups.map((g) => (
        <div className="md-sub" key={g.id}>
          <span className="md-sub__label">{g.label}</span>
          {g.items.map((it) => (
            <Row key={it.id} item={it} />
          ))}
          {g.addons ? <Addons addons={g.addons} /> : null}
        </div>
      ))}
      {section.addons ? <Addons addons={section.addons} /> : null}
    </div>
  );
}

function SectionHead({ section }: { section: MenuSectionType }) {
  const titleClass =
    section.emphasis === "utility" ? "md-sec__title md-sec__title--utility" : "md-sec__title";
  const renderTitle = () => {
    if (section.italicWord) {
      // Split title like "Pastelería y " + italic "Dulces."
      return (
        <span className={titleClass}>
          <span style={{ fontStyle: "normal" }}>{section.title}</span>{" "}
          {section.italicWord}
        </span>
      );
    }
    return <span className={titleClass}>{section.title}</span>;
  };
  return (
    <div className="md-sec__head">
      <div className="md-sec__title-row">
        <span className="md-sec__numeral">§ {section.numeral}</span>
        {renderTitle()}
      </div>
      <span className="md-sec__lede">{section.lede}</span>
      {section.serviceWindow ? (
        <span className="md-sec__service">{section.serviceWindow}</span>
      ) : null}
    </div>
  );
}

// Show at most 4 dishes per Pastelería subgroup — full selection lives in
// the vitrina, signage stays at-a-glance.
const PASTRY_ITEMS_PER_GROUP = 4;

function PastryGroup({ group }: { group: MenuSubgroup }) {
  const capped = group.items.slice(0, PASTRY_ITEMS_PER_GROUP);
  const half = Math.ceil(capped.length / 2);
  const left = capped.slice(0, half);
  const right = capped.slice(half);
  return (
    <div className="md-sub">
      <span className="md-sub__label">{group.label}</span>
      <div className="md-pastry">
        <div className="md-pastry__col">
          {left.map((it) => (
            <PastryRow key={it.id} item={it} />
          ))}
        </div>
        <div className="md-pastry__col">
          {right.map((it) => (
            <PastryRow key={it.id} item={it} />
          ))}
        </div>
      </div>
    </div>
  );
}

function MenuEjecutivoBox({ backendExecutive }: { backendExecutive: ExecutiveMenu | null }) {
  if (!backendExecutive) return null;
  const priceLabel = backendExecutive.price_label;
  const subline = backendExecutive.subline;

  type Course = { tag: string; name: string; note?: string };
  const CourseCol = ({ tag, name, note }: Course) => (
    <div className="md-ejec__course-col">
      <div className="md-ejec__course">
        <span className="md-ejec__tag">{tag}</span>
        <span className="md-ejec__dish">{name}</span>
      </div>
      {note ? <span className="md-ejec__note">{note}</span> : null}
    </div>
  );
  return (
    <div className="md-ejec">
      <div className="md-ejec__head">
        <div className="md-ejec__title-row">
          <span className="md-ejec__numeral">§ 07</span>
          <span className="md-ejec__title">Menu Ejecutivo.</span>
        </div>
        <span className="md-ejec__price">{priceLabel}</span>
      </div>
      <span className="md-ejec__sub">{subline}</span>
      <div className="md-ejec__courses">
        {backendExecutive.courses.map((c) => (
          <CourseCol key={c.tag} tag={c.tag} name={c.name} note={c.note} />
        ))}
      </div>
    </div>
  );
}

function splitByColumn(sections: MenuSectionType[]): {
  left: MenuSectionType[];
  right: MenuSectionType[];
} {
  const left: MenuSectionType[] = [];
  const right: MenuSectionType[] = [];
  for (const s of sections) {
    if ((LEFT_SECTIONS as readonly string[]).includes(s.id)) left.push(s);
    else right.push(s);
  }
  return { left, right };
}

function MenuDisplayShell({
  current,
  dateLabel,
  closedToday,
  editionMark,
  backendExecutive,
  festive = false
}: {
  current: Schedule;
  dateLabel: string;
  closedToday: boolean;
  editionMark: string;
  backendExecutive: ExecutiveMenu | null;
  festive?: boolean;
}) {
  const visible = menuSections.filter((s) => matchesSchedule(current, s.schedule));
  const { left, right } = splitByColumn(visible);

  // Signage is a show display — hide prices everywhere except the Menu
  // Ejecutivo block (where the $10.990 price is part of the program copy).
  const renderSection = (s: MenuSectionType) =>
    s.id === "menu-ejecutivo" ? (
      <MenuEjecutivoBox key={s.id} backendExecutive={backendExecutive} />
    ) : (
      <SectionBlock key={s.id} section={s} current={current} />
    );

  return (
    <div className="md-stage">
      <header className="md-mast">
        <div className="md-mast__top">
          <div className="md-edition">
            <span className="md-edition__rule" aria-hidden />
            <span className="md-edition__label">{editionMark}</span>
          </div>
          <span className="md-mast__date">{dateLabel}</span>
        </div>
        <div className="md-mast__lockup">
          <LogoLockup
            isotipo={88}
            wordmarkSize={88}
            wordmarkLine={88}
            subSize={12}
            gap={22}
            isotipoColor="#1A1A1A"
            festive={festive}
            wordmarkColor="#1A1A1A"
          />
          <span className="md-mast__claim">la carta del día.</span>
        </div>
        <div className="md-mast__service">
          <span className="md-mast__where">Magnere 1570 · Local 105 · Providencia</span>
          <span className="md-mast__hours">08:00 — cierre</span>
        </div>
      </header>

      {closedToday ? (
        <aside className="md-closed">
          <span className="md-closed__label">Cerrado hoy · Abrimos mañana</span>
        </aside>
      ) : null}

      <main className="md-body">
        <div className="md-col">{left.map(renderSection)}</div>
        <div className="md-col">{right.map(renderSection)}</div>
      </main>

      <footer className="md-colo">
        <div className="md-colo__left">
          <span className="md-colo__slogan">Tómate tu tiempo. Pide en barra.</span>
          <span className="md-colo__hours">
            {current === "weekend"
              ? "VIE 08:00 — CIERRE  ·  SAB 08:00 — CIERRE"
              : "LUN — JUE 08:00 — CIERRE  ·  Cocina 13:00 — 17:00  ·  Onces 17:00 — cierre"}
          </span>
        </div>
        <div className="md-colo__right">
          <div className="md-colo__qr-label">
            <span className="md-colo__qr-label-eyebrow">Carta completa</span>
            <span className="md-colo__qr-label-url">derivastudio.cl/menu</span>
          </div>
          <Image
            className="md-colo__qr"
            src="/brand/deriva-menu-qr-branded.png"
            alt="Escanea para ver la carta completa"
            width={200}
            height={200}
            priority
          />
        </div>
      </footer>
    </div>
  );
}

export async function LiveMenuDisplay() {
  await connection();
  const now = new Date();
  const current = getCurrentSchedule(now);
  const dateLabel = getMenuEjecutivoDateLabel(now);
  const closedToday = isClosedToday(now);
  const editionMark = getEditionMark(now);
  const backendExecutive = await getPublicExecutiveMenu();
  return (
    <MenuDisplayShell
      current={current}
      dateLabel={dateLabel}
      closedToday={closedToday}
      editionMark={editionMark}
      backendExecutive={backendExecutive}
      festive={isFiestasPatriasWindow(now)}
    />
  );
}

export default function MenuDisplayPage() {
  return (
    <Suspense
      fallback={
        <MenuDisplayShell
          current="weekday"
          dateLabel="HOY"
          closedToday={false}
          editionMark="Vol. 001"
          backendExecutive={null}
        />
      }
    >
      <LiveMenuDisplay />
    </Suspense>
  );
}
