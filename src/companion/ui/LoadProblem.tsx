"use client";

import { useTranslations } from "next-intl";

/** In place of content that could not load. Says whether it is the connection. */
export function LoadProblem({ paused, onRetry, dark = false }: { paused: boolean; onRetry: () => void; dark?: boolean }) {
  const t = useTranslations("status");
  return (
    <section role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, paddingTop: 28 }}>
      <h2 className="c-h2">{t(paused ? "offline_title" : "failed_title")}</h2>
      <p className="c-soft">{t(paused ? "offline_body" : "failed_body")}</p>
      <button type="button" className={`c-btn c-btn--small${dark ? " c-btn--cream" : ""}`} style={{ marginTop: 8 }} onClick={onRetry}>
        {t("retry")}
      </button>
    </section>
  );
}
