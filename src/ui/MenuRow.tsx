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
  available?: boolean;
};

/** One line of the carta. An unavailable item stays readable but is not a link. */
export function MenuRow({ href, name, spec, priceClp, priceLabel, available = true }: MenuRowProps) {
  const t = useTranslations("menu");
  const price = priceLabel ?? (typeof priceClp === "number" ? clp(priceClp) : "");
  const body = (
    <>
      <span className="c-item__head">
        <span className="c-item__name">{name}</span>
        {available ? <span className="c-num">{price}</span> : <span className="c-small">{t("soon")}</span>}
      </span>
      {spec ? <span className="c-soft c-small">{spec}</span> : null}
    </>
  );
  return available ? (
    <Link href={href} className="c-item">{body}</Link>
  ) : (
    <div className="c-item c-soft">{body}</div>
  );
}
