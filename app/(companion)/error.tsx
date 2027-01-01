"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

// Catches anything thrown inside the app without losing the tab bar.
export default function CompanionError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("status");
  useEffect(() => {
    console.error("[Deriva]", error);
  }, [error]);

  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <div className="c-state" role="alert">
          <h1 className="c-h1">{t("error_title")}</h1>
          <p className="c-soft">{t("error_body")}</p>
        </div>
        <div className="c-actions">
          <button type="button" className="c-btn" onClick={() => reset()}>{t("retry")}</button>
          <a href="/hoy" className="c-btn c-btn--outline">{t("go_today")}</a>
        </div>
      </main>
    </div>
  );
}
