import Link from "next/link";

import type { PublicMenuView } from "../../../../src/api/hooks";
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
  promotionIndex: number | null;
  authorIndex: number | null;
  labels: TodayMenuLabels;
  offerLabels: MenuOfferCardLabels;
  onPromotionIndexChange: (index: number) => void;
  onAuthorIndexChange: (index: number) => void;
};

/** Presentational discovery panels. The payload stays backend-owned. */
export function TodayMenuPanels({
  menu,
  locale,
  promotionIndex,
  authorIndex,
  labels,
  offerLabels,
  onPromotionIndexChange,
  onAuthorIndexChange
}: Props) {
  const promotions = collectMenuPromotions(menu);
  const coffees = collectAvailableAuthorCoffees(menu);
  const promotion = promotions[promotionIndex ?? -1];
  const coffee = coffees[authorIndex ?? -1];
  const price = coffee && (coffee.price_label ?? (typeof coffee.price_clp === "number" ? clp(coffee.price_clp) : null));

  return (
    <div className="c-split c-split--today" style={{ paddingTop: 24 }}>
      <section aria-labelledby="today-author-title">
        <PanelHeader
          title={labels.authorCoffee}
          id="today-author-title"
          count={coffees.length}
          index={authorIndex}
          previousLabel={labels.previousCoffee}
          nextLabel={labels.nextCoffee}
          onChange={onAuthorIndexChange}
        />
        {coffee ? (
          <article aria-label={`${labels.authorCoffeeItem}: ${coffee.name}`}>
            <Link href={`/carta/${coffee.id}`} className="c-feature">
              {coffee.image_url ? (
                // Keyed so a new photo never shows under the previous name.
                // eslint-disable-next-line @next/next/no-img-element
                <img key={coffee.id} src={coffee.image_url} alt="" className="c-photo c-swap" />
              ) : null}
              <span className="c-item__head">
                <strong>{coffee.name}</strong>
                {price ? <span className="c-num">{price}</span> : null}
              </span>
              {coffee.author ? <span className="c-soft c-small">{labels.authorBy} {coffee.author}</span> : null}
              {coffee.description ? <span className="c-soft">{coffee.description}</span> : null}
              {coffee.tasting_note ? <span className="c-soft c-small">{coffee.tasting_note}</span> : null}
              <span className="c-link">{labels.viewMenu}</span>
            </Link>
          </article>
        ) : (
          <p className="c-soft">{labels.authorEmpty}</p>
        )}
      </section>

      <section className="c-section" aria-labelledby="today-promotions-title">
        <PanelHeader
          title={labels.promotions}
          id="today-promotions-title"
          count={promotions.length}
          index={promotionIndex}
          previousLabel={labels.previousPromotion}
          nextLabel={labels.nextPromotion}
          onChange={onPromotionIndexChange}
        />
        {promotion ? (
          <MenuOfferCard
            key={promotion.offer.id}
            offer={promotion.offer}
            sectionTitle={promotion.sectionTitle}
            locale={locale}
            labels={offerLabels}
            compact
          />
        ) : (
          <p className="c-soft">{labels.promotionsEmpty}</p>
        )}
      </section>
    </div>
  );
}

function PanelHeader({
  title,
  id,
  count,
  index,
  previousLabel,
  nextLabel,
  onChange
}: {
  title: string;
  id: string;
  count: number;
  index: number | null;
  previousLabel: string;
  nextLabel: string;
  onChange: (next: number) => void;
}) {
  const current = index === null ? 0 : index + 1;
  return (
    <div className="c-head" style={{ minHeight: 44, paddingBottom: 12 }}>
      <h2 id={id} className="c-h2">{title}</h2>
      {count > 1 ? (
        <div className="c-step">
          <span aria-live="polite" className="c-num c-soft" style={{ fontSize: 14 }}>{current}/{count}</span>
          <button type="button" className="c-round" aria-label={previousLabel} onClick={() => onChange((current - 2 + count) % count)}>
            <ArrowGlyph back />
          </button>
          <button type="button" className="c-round" aria-label={nextLabel} onClick={() => onChange(current % count)}>
            <ArrowGlyph />
          </button>
        </div>
      ) : null}
    </div>
  );
}
