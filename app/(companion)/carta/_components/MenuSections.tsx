"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useTranslations } from "next-intl";

import type { ExecutiveMenu, PublicMenuItem, PublicMenuSection, PublicMenuView } from "../../../../src/api/hooks";
import type { Locale } from "../../../../src/i18n/locale";
import { MenuRow } from "../../../../src/ui/MenuRow";
import { MenuOfferCard, type MenuOfferCardLabels } from "./MenuOfferCard";

export function MenuSections({
  menu,
  locale,
  offerLabels
}: {
  menu: PublicMenuView;
  locale: Locale;
  offerLabels: MenuOfferCardLabels;
}) {
  const t = useTranslations("menu");
  const sections = menu.sections ?? [];
  const [sectionId, setSectionId] = useState("");
  const active = sections.find((section) => section.id === sectionId) ?? sections[0];
  const bar = useRef<HTMLDivElement>(null);

  if (!active) return <p className="c-soft" style={{ paddingTop: 24 }}>{t("empty")}</p>;

  function choose(id: string, button: HTMLElement) {
    setSectionId(id);
    button.scrollIntoView({ block: "nearest", inline: "center" });
    // Deep in a long section, start the next one at its first row.
    const top = (bar.current?.parentElement?.getBoundingClientRect().top ?? 0) + window.scrollY - 1;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
  }

  return (
    <div className="c-carta">
      <div ref={bar} className="c-rail-well">
        <div className="c-chips" role="group" aria-label={t("sections")}>
          {sections.map((section) => (
            <button
              key={section.id}
              type="button"
              className="c-chip"
              aria-pressed={section.id === active.id}
              onClick={(event) => choose(section.id, event.currentTarget)}
            >
              {section.title}
            </button>
          ))}
        </div>
      </div>
      <div style={{ minWidth: 0 }}>
        {menu.closed_today && menu.closed_label ? <p className="c-note">{menu.closed_label}</p> : null}
        <SectionBody key={active.id} section={active} locale={locale} offerLabels={offerLabels} />
      </div>
    </div>
  );
}

function SectionBody({
  section,
  locale,
  offerLabels
}: {
  section: PublicMenuSection;
  locale: Locale;
  offerLabels: MenuOfferCardLabels;
}) {
  const addons = section.addons ?? [];
  return (
    <div className="c-swap">
      <div className="c-group">
        <div>
          <h2 className="c-h2 c-carta__title">
            {section.title}
            {section.italic_word ? ` ${section.italic_word}` : ""}
          </h2>
          {section.lede ? <p className="c-soft" >{section.lede}</p> : null}
          {section.service_window ? <p className="c-soft c-small" style={{ paddingTop: 4 }}>{section.service_window}</p> : null}
        </div>
        {(section.offers ?? []).length > 0 ? (
          <div className="c-stack c-offers">
            {(section.offers ?? []).map((offer) => (
              <MenuOfferCard key={offer.id} offer={offer} locale={locale} labels={offerLabels} />
            ))}
          </div>
        ) : null}
        {section.executive_menu ? <ExecutiveMenuBlock menu={section.executive_menu} /> : null}
        <ItemList items={section.items ?? []} />
      </div>
      {(section.subgroups ?? []).map((subgroup) => (
        <section key={subgroup.id} className="c-group" aria-labelledby={`group-${subgroup.id}`}>
          <h3 id={`group-${subgroup.id}`} className="c-kicker">{subgroup.label}</h3>
          <ItemList items={subgroup.items ?? []} />
          {subgroup.addons ? <AddonBlock addons={[subgroup.addons]} /> : null}
        </section>
      ))}
      {addons.length > 0 ? <AddonBlock label={section.addons_before} addons={addons} /> : null}
    </div>
  );
}

function ItemList({ items }: { items: PublicMenuItem[] }) {
  const visible = items.filter(Boolean);
  if (visible.length === 0) return null;
  return (
    <ul className="c-list c-list--dishes">
      {visible.map((item) => (
        <li key={item.id}>
          <MenuRow
            href={`/carta/${item.id}`}
            name={item.name}
            spec={item.description}
            priceClp={item.price_clp}
            priceLabel={item.price_label}
            imageUrl={item.image_url}
            available={item.available}
          />
        </li>
      ))}
    </ul>
  );
}

function ExecutiveMenuBlock({ menu }: { menu: ExecutiveMenu }) {
  return (
    <section className="c-offer">
      <span className="c-item__head">
        <strong className="c-item__name">{menu.hero}</strong>
        <span className="c-num">{menu.price_label}</span>
      </span>
      <p className="c-soft">{menu.subline}</p>
      <p className="c-small">{menu.hours}</p>
      <ol className="c-rows">
        {menu.courses.map((course) => (
          <li key={course.id} className="c-item">
            <span className="c-soft c-small">{course.tag}</span>
            <span style={{ fontWeight: 700 }}>{course.name}</span>
            {course.note ? <span className="c-soft c-small">{course.note}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}

function AddonBlock({ label, addons }: { label?: string; addons: NonNullable<PublicMenuSection["addons"]> }) {
  return (
    <div className="c-stack">
      {label ? <p className="c-soft c-small">{label}</p> : null}
      {addons.map((addon) => (
        <div key={`${addon.label}-${addon.chips.join(",")}`} className="c-well">
          <p className="c-item__head"><span style={{ fontWeight: 700 }}>{addon.label}</span>{addon.hint ? <span className="c-num">{addon.hint}</span> : null}</p>
          <p className="c-soft c-small">{addon.chips.join(" · ")}</p>
        </div>
      ))}
    </div>
  );
}
