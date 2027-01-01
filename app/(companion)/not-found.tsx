"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Paper, Room } from "../../src/companion/ui/Planes";

export default function CompanionNotFound() {
  const t = useTranslations("status");
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Room photo="bar">
          <div className="c-state">
            <h1 className="c-h1">{t("missing_title")}</h1>
            <p className="c-soft">{t("missing_body")}</p>
          </div>
        </Room>
        <Paper>
        <div className="c-actions" style={{ paddingTop: 0 }}>
          <Link href="/hoy" className="c-btn">{t("go_today")}</Link>
        </div>
        </Paper>
      </main>
    </div>
  );
}
