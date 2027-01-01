"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Room } from "../../../../src/companion/ui/Planes";

export function CartaHeader() {
  const t = useTranslations("menu");
  return (
    <Room wide>
      <div className="c-head">
        <h1 className="c-h1">{t("title")}</h1>
        <Link href="/favoritos" className="c-pill">{t("favorites")}</Link>
      </div>
    </Room>
  );
}
