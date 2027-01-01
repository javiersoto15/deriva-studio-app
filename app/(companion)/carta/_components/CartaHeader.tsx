"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

export function CartaHeader() {
  const t = useTranslations("menu");
  return (
    <header className="c-masthead">
      <h1 className="c-h1 c-h1--big">{t("title")}</h1>
      <Link href="/favoritos" className="c-link">{t("favorites")}</Link>
    </header>
  );
}
