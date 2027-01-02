"use client";

import { useTranslations } from "next-intl";

/** Visually hidden until focused. */
export function SkipLink() {
  return <a href="#main-content" className="sr-only-focusable">{useTranslations("common")("skip")}</a>;
}
