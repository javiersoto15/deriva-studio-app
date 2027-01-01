import React from "react";

import {
  groupByTier,
  hasMultipleOriginPrices,
  originName,
  renderableOrigins,
  type PricedOrigin
} from "../../../../../src/api/origin-pricing";

// Origin-level pricing for the carta item detail. Generic on purpose: it renders
// for ANY MenuItemView that carries priced `origin_options`, never for a specific
// item id. Every string and every number here is backend-owned — the frontend
// only decides layout, ordering is taken verbatim from the response, and tier
// headings come from `tier_label`. No price is ever derived from a tier.
//
// This is an informational menu view, not an order configurator: no inputs, no
// selection state, no CTA.

function formatCLP(price: number): string {
  // CLP formatting is currency-shaped, not locale copy: the peso is always
  // rendered with es-CL grouping regardless of the UI language.
  return `$${price.toLocaleString("es-CL")}`;
}

/**
 * The item price string. Always the backend `price_clp` — never a minimum, a
 * constant, or anything derived from the origin list. Returns null when the
 * backend gave us no price, so callers render nothing rather than a fake value.
 */
export function itemPriceLabel(
  priceClp: number | undefined | null,
  origins: readonly PricedOrigin[] = [],
  fromPrefix?: string
): string | null {
  if (typeof priceClp !== "number") return null;
  const price = formatCLP(priceClp);
  if (!hasMultipleOriginPrices(origins)) return price;
  return fromPrefix ? `${fromPrefix} ${price}` : price;
}

export function ItemPriceRow({
  priceClp,
  origins,
  label,
  fromPrefix
}: {
  priceClp?: number | null;
  origins?: readonly PricedOrigin[];
  label: string;
  fromPrefix?: string;
}) {
  const price = itemPriceLabel(priceClp, origins, fromPrefix);

  return (
    <div className="c-item__head">
      <span className="c-soft">{label}</span>
      {price ? <span className="c-num">{price}</span> : null}
    </div>
  );
}

export function OriginPriceList({
  origins,
  label,
  defaultMarker
}: {
  origins?: readonly PricedOrigin[];
  /** Localized accessible + visible section heading (e.g. "Orígenes"). */
  label: string;
  /** Localized marker for the backend default origin (e.g. "Origen de barra"). */
  defaultMarker: string;
}) {
  const available = renderableOrigins(origins);
  if (available.length === 0) return null;

  return (
    <section aria-label={label} className="c-section" style={{ paddingTop: 24 }}>
      <h2 className="c-h2">{label}</h2>
      {groupByTier(available).map((group, groupIndex) => (
        <div key={group.tier ?? `tier-${groupIndex}`}>
          {group.tierLabel ? <h3 className="c-kicker" style={{ padding: "8px 0" }}>{group.tierLabel}</h3> : null}
          <ul className="c-list">
            {group.origins.map((origin) => (
              <li key={origin.id} className="c-item">
                <span className="c-item__head">
                  <span className="c-item__name">{originName(origin)}</span>
                  <span className="c-num">{formatCLP(origin.price_clp as number)}</span>
                </span>
                {origin.default === true ? <span className="c-soft c-small">{defaultMarker}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
