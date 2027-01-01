"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import { clp } from "../api/offer-variants";

export type MenuRowProps = {
  href: string;
  name: string;
  spec?: string;
  priceClp?: number;
  priceLabel?: string;
  imageUrl?: string;
  available?: boolean;
};

/** One line of the carta. An unavailable item stays readable but is not a link. */
export function MenuRow({ href, name, spec, priceClp, priceLabel, imageUrl, available = true }: MenuRowProps) {
  const t = useTranslations("menu");
  const price = priceLabel ?? (typeof priceClp === "number" ? clp(priceClp) : "");
  const body = (
    <>
      <span className="c-dish__text">
        <span className="c-item__name">{name}</span>
        {spec ? <span className="c-soft c-small c-dish__spec">{spec}</span> : null}
        {available ? (price ? <span className="c-num">{price}</span> : null) : <span className="c-small">{t("soon")}</span>}
      </span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {imageUrl ? <img src={imageUrl} alt="" loading="lazy" /> : null}
    </>
  );
  return available ? (
    <Link href={href} className="c-dish">{body}</Link>
  ) : (
    <div className="c-dish c-soft" data-unavailable="true">{body}</div>
  );
}
