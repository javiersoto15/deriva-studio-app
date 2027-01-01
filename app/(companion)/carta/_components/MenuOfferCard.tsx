import Link from "next/link";

import {
  clp,
  commonComponents,
  formatWindow,
  hasControlledSelection,
  offerShape,
  resolveComponents,
  type PublicMenuOffer
} from "../../../../src/api/offer-variants";
import type { Locale } from "../../../../src/i18n/locale";

export type MenuOfferCardLabels = {
  offer: string;
  includes: string;
  rates: string;
  soldOut: string;
  included: string;
  fixedPrice: string;
  supplement: string;
  controlledSelection: string;
};

type Props = {
  offer: PublicMenuOffer;
  locale: Locale;
  labels: MenuOfferCardLabels;
  sectionTitle?: string;
  /** Prices only; the full carta lists what each option includes. */
  compact?: boolean;
  /** Where a shortened offer continues. */
  more?: string;
};

/** How many prices a shortened offer shows before pointing to the carta. */
const COMPACT_ROWS = 3;

/** Display-only companion card for backend-authored offers and prices. */
export function MenuOfferCard({ offer, locale, labels, sectionTitle, compact = false, more }: Props) {
  const shape = offerShape(offer);
  const windows = offer.service_windows ?? [];

  return (
    <article className="c-offer" aria-label={`${labels.offer}: ${offer.title}`}>
      <div>
        {sectionTitle ? <p className="c-kicker" style={{ paddingBottom: 4 }}>{sectionTitle}</p> : null}
        <h3 className="c-item__name">{offer.title}</h3>
        {offer.description ? <p className={`c-soft c-small${compact ? " c-dish__spec" : ""}`}>{offer.description}</p> : null}
      </div>

      {windows.length > 0 ? (
        <ul aria-label={labels.offer} className="c-num" style={{ fontSize: 13, lineHeight: "18px" }}>
          {windows.map((window) => <li key={window.id}>{formatWindow(window, locale)}</li>)}
        </ul>
      ) : null}

      {shape === "variants" ? <VariantPrices offer={offer} labels={labels} compact={compact} /> : null}
      {shape === "detail" ? <OfferDetail offer={offer} labels={labels} compact={compact} /> : null}
      {more ? <Link href="/carta" className="c-link">{more}</Link> : null}
    </article>
  );
}

function VariantPrices({ offer, labels, compact }: { offer: PublicMenuOffer; labels: MenuOfferCardLabels; compact: boolean }) {
  const variants = offer.variants ?? [];
  const shared = commonComponents(variants);
  const sharedKeys = new Set(shared.map(componentKey));

  return (
    <>
      {shared.length > 0 ? (
        <div className="c-offer__parts c-soft">
          <b>{labels.includes}</b>{" "}
          <ComponentLine components={shared} labels={labels} />
        </div>
      ) : null}

      <ul aria-label={labels.rates} className={`c-rows c-offer__rows${!compact && variants.length > 3 ? " c-offer__rows--many" : ""}`}>
        {(compact ? variants.slice(0, COMPACT_ROWS) : variants).map((variant) => {
          const remaining = resolveComponents(variant.components).filter(
            (component) => !sharedKeys.has(componentKey(component)) && !repeatsLabel(component, variant.label)
          );
          return (
            <li key={variant.id}>
              <span className="c-item__head">
                <span>{variant.label}</span>
                <span className="c-num">{clp(variant.price_clp)}</span>
              </span>
              {!compact && remaining.length > 0 ? (
                <div className="c-offer__parts c-soft"><ComponentLine components={remaining} labels={labels} /></div>
              ) : null}
            </li>
          );
        })}
      </ul>

      {!compact && hasControlledSelection(variants) ? <p className="c-soft c-small">{labels.controlledSelection}</p> : null}
    </>
  );
}

function OfferDetail({ offer, labels, compact }: { offer: PublicMenuOffer; labels: MenuOfferCardLabels; compact: boolean }) {
  const detail = offer.detail;
  if (!detail) return null;
  return (
    <>
      {detail.title ? <p className="c-small" style={{ fontWeight: 700 }}>{detail.title}</p> : null}
      {detail.description ? <p className="c-soft">{detail.description}</p> : null}
      {detail.items.length > 0 ? (
        <ul className="c-rows">
          {(compact ? detail.items.slice(0, COMPACT_ROWS) : detail.items).map(({ item, quantity, pricing }, index) => (
            <li key={`${item.id}-${index}`}>
              <Link href={`/carta/${item.id}`} className="c-item">
                <span className="c-item__head">
                  <span>
                    {item.name}
                    {quantity > 1 ? <span className="c-soft"> ×{quantity}</span> : null}
                    {item.available === false ? <span className="c-soft"> · {labels.soldOut}</span> : null}
                  </span>
                  {item.price_label || typeof item.price_clp === "number" ? (
                    <span className="c-num">{item.price_label ?? clp(item.price_clp as number)}</span>
                  ) : null}
                </span>
                {pricing ? <span className="c-small" style={{ fontWeight: 700 }}>{formatPricing(pricing, labels)}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

/** Parts read as one line, so a long list of prices stays a list of prices. */
function ComponentLine({ components, labels }: { components: ReturnType<typeof resolveComponents>; labels: MenuOfferCardLabels }) {
  return (
    <ul className="c-inline">
      {components.map((component) => (
        <li key={component.id}><ComponentName component={component} labels={labels} /></li>
      ))}
    </ul>
  );
}

function ComponentName({
  component,
  labels
}: {
  component: ReturnType<typeof resolveComponents>[number];
  labels: MenuOfferCardLabels;
}) {
  const amount = component.quantity > 1 ? `×${component.quantity} ` : "";
  if (component.kind === "selection") return <>{amount}{component.label}†</>;
  return (
    <>
      {amount}{component.name}
      {!component.available ? <span className="c-soft"> · {labels.soldOut}</span> : null}
    </>
  );
}

function componentKey(component: ReturnType<typeof resolveComponents>[number]): string {
  return component.kind === "item"
    ? `item:${component.quantity}:${component.name}`
    : `selection:${component.quantity}:${component.label}`;
}

/** "x2 Americano" already says "×2 Americano"; it is not said twice. */
function repeatsLabel(component: ReturnType<typeof resolveComponents>[number], label: string): boolean {
  if (component.kind !== "item" || !component.available) return false;
  const plain = (text: string) => text.replace(/×/g, "x").replace(/\s+/g, " ").trim().toLowerCase();
  return plain(label) === plain(`${component.quantity > 1 ? `x${component.quantity} ` : ""}${component.name}`);
}

function formatPricing(
  pricing: NonNullable<NonNullable<PublicMenuOffer["detail"]>["items"][number]["pricing"]>,
  labels: MenuOfferCardLabels
): string | null {
  if (pricing.kind === "included") return labels.included;
  if (typeof pricing.amount_clp !== "number") return null;
  if (pricing.kind === "fixed") return `${labels.fixedPrice} · ${clp(pricing.amount_clp)}`;
  if (pricing.kind === "supplement") return `+ ${clp(pricing.amount_clp)} · ${labels.supplement}`;
  return null;
}
