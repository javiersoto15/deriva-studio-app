"use client";

import { useTranslations } from "next-intl";

/** In place of content that could not load. Says whether it is the connection. */
export function LoadProblem({ paused, onRetry }: { paused: boolean; onRetry: () => void }) {
  const t = useTranslations("status");
  return (
    <section role="alert" className="c-card c-state">
      <h2 className="c-h2">{t(paused ? "offline_title" : "failed_title")}</h2>
      <p className="c-soft">{t(paused ? "offline_body" : "failed_body")}</p>
      <button type="button" className="c-btn c-btn--small" style={{ alignSelf: "flex-start", marginTop: 8 }} onClick={onRetry}>
        {t("retry")}
      </button>
    </section>
  );
}
