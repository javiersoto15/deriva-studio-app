"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

export default function CompanionNotFound() {
  const t = useTranslations("status");
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <div className="c-state">
          <h1 className="c-h1">{t("missing_title")}</h1>
          <p className="c-soft">{t("missing_body")}</p>
        </div>
        <div className="c-actions">
          <Link href="/hoy" className="c-btn">{t("go_today")}</Link>
        </div>
      </main>
    </div>
  );
}
