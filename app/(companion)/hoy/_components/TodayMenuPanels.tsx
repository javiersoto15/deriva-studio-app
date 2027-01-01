"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";

import type { PublicMenuItem, PublicMenuView } from "../../../../src/api/hooks";
import { clp } from "../../../../src/api/offer-variants";
import type { Locale } from "../../../../src/i18n/locale";
import {
  collectAvailableAuthorCoffees,
  collectMenuPromotions
} from "../../../../src/companion/menu-discovery";
import { ArrowGlyph } from "../../../../src/companion/ui/Glyphs";
import { MenuOfferCard, type MenuOfferCardLabels } from "../../carta/_components/MenuOfferCard";

export type TodayMenuLabels = {
  promotions: string;
  promotionsEmpty: string;
  authorCoffee: string;
  authorCoffeeItem: string;
  authorEmpty: string;
  previousPromotion: string;
  nextPromotion: string;
  previousCoffee: string;
  nextCoffee: string;
  viewMenu: string;
  authorBy: string;
};

type Props = {
  menu: PublicMenuView;
  locale: Locale;
  /** Which one leads today. */
  promotionIndex: number | null;
  authorIndex: number | null;
  labels: TodayMenuLabels;
  offerLabels: MenuOfferCardLabels;
};

/** Presentational discovery panels. The payload stays backend-owned. */
export function TodayMenuPanels({ menu, locale, promotionIndex, authorIndex, labels, offerLabels }: Props) {
  const promotions = startingAt(collectMenuPromotions(menu), promotionIndex);
  const coffees = startingAt(collectAvailableAuthorCoffees(menu), authorIndex);

  return (
    <>
      <Rail
        id="today-author-title"
        title={labels.authorCoffee}
        empty={labels.authorEmpty}
        previousLabel={labels.previousCoffee}
        nextLabel={labels.nextCoffee}
      >
        {coffees.map((coffee, index) => (
          <li key={coffee.id}>
            <CoffeeCard coffee={coffee} labels={labels} position={coffees.length > 1 ? `${index + 1}/${coffees.length}` : null} />
          </li>
        ))}
      </Rail>
      <Rail
        id="today-promotions-title"
        title={labels.promotions}
        empty={labels.promotionsEmpty}
        previousLabel={labels.previousPromotion}
        nextLabel={labels.nextPromotion}
      >
        {promotions.map((promotion) => (
          <li key={promotion.offer.id}>
            <MenuOfferCard
              offer={promotion.offer}
              sectionTitle={promotion.sectionTitle}
              locale={locale}
              labels={offerLabels}
              compact
              more={labels.viewMenu}
            />
          </li>
        ))}
      </Rail>
    </>
  );
}

function CoffeeCard({ coffee, labels, position }: { coffee: PublicMenuItem; labels: TodayMenuLabels; position: string | null }) {
  const price = coffee.price_label ?? (typeof coffee.price_clp === "number" ? clp(coffee.price_clp) : null);
  const plate = (
    <span className="c-feature__plate">
      <strong>{coffee.name}</strong>
      {coffee.author ? <span className="c-soft c-small">{labels.authorBy} {coffee.author}</span> : null}
      {!coffee.image_url && coffee.description ? <span className="c-soft">{coffee.description}</span> : null}
      {price ? <span className="c-num" style={{ paddingTop: 2, fontSize: 15 }}>{price}</span> : null}
    </span>
  );
  return (
    <Link href={`/carta/${coffee.id}`} className={`c-feature${coffee.image_url ? "" : " c-feature--type"}`} aria-label={`${labels.authorCoffeeItem}: ${coffee.name}`}>
      {coffee.image_url ? (
        <span className="c-feature__photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={coffee.image_url} alt="" />
        </span>
      ) : null}
      {position ? <span className="c-num c-count-pill" aria-hidden="true">{position}</span> : null}
      {plate}
    </Link>
  );
}

function startingAt<T>(items: T[], index: number | null): T[] {
  return index === null ? items : [...items.slice(index), ...items.slice(0, index)];
}

/** Swiped on phones. Arrows appear from tablet width, only when something is out of view. */
function Rail({
  id,
  title,
  empty,
  previousLabel,
  nextLabel,
  children
}: {
  id: string;
  title: string;
  empty: string;
  previousLabel: string;
  nextLabel: string;
  children: ReactNode[];
}) {
  const rail = useRef<HTMLUListElement>(null);
  const move = (direction: 1 | -1) => {
    const list = rail.current;
    const card = list?.firstElementChild;
    if (!list || !card) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollBy({ left: direction * (card.clientWidth + 12), behavior: still ? "instant" : "smooth" });
  };
  return (
    <section className="c-section" aria-labelledby={id}>
      <div className="c-head">
        <h2 id={id} className="c-h2">{title}</h2>
        {children.length > 1 ? (
          <div className="c-step" data-many={children.length > 3 || undefined}>
            <button type="button" className="c-round" aria-label={previousLabel} onClick={() => move(-1)}><ArrowGlyph back /></button>
            <button type="button" className="c-round" aria-label={nextLabel} onClick={() => move(1)}><ArrowGlyph /></button>
          </div>
        ) : null}
      </div>
      {children.length > 0 ? <ul ref={rail} className="c-rail">{children}</ul> : <p className="c-well c-soft">{empty}</p>}
    </section>
  );
}
