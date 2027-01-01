"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useActivity, type ActivityLedgerEntry } from "../../../src/api/hooks";
import { signedPoints } from "../../../src/companion/points";
import { BackGlyph } from "../../../src/companion/ui/Glyphs";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { santiagoDay } from "../../../src/lib/santiago";

export default function ActividadPage() {
  const t = useTranslations("activity");
  const locale = useLocale();
  const { data, isPaused, isError, refetch } = useActivity();

  const days = new Map<string, ActivityLedgerEntry[]>();
  for (const entry of data?.entries ?? []) {
    const day = santiagoDay(new Date(entry.at));
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  const dayLabel = new Intl.DateTimeFormat(locale === "es" ? "es-CL" : locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Santiago"
  });

  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <div className="c-head">
          <Link href="/cartera" className="c-back"><BackGlyph />{t("back")}</Link>
          {days.size > 0 && <Link href="/feedback" className="c-link">{t("share_review")}</Link>}
        </div>
        <h1 className="c-h1" style={{ padding: "8px 0 18px" }}>{t("title")}</h1>

        {!data ? (
          isError || isPaused ? (
            <LoadProblem paused={isPaused} onRetry={() => void refetch()} />
          ) : (
            <div className="c-late" aria-busy="true">
              <p className="sr-only" role="status">{t("loading")}</p>
              {[0, 1, 2].map((row) => (
                <div key={row} className="c-entry">
                  <span className="c-skel" style={{ width: 150, height: 15, marginBottom: 10 }} />
                  <span className="c-skel" style={{ width: "70%", height: 18 }} />
                </div>
              ))}
            </div>
          )
        ) : days.size === 0 ? (
          <section style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--c-line)", paddingTop: 18 }}>
            <h2 className="c-h2">{t("empty_title")}</h2>
            <p className="c-soft">{t("empty_body")}</p>
            <Link href="/sumar-visita" className="c-btn" style={{ marginTop: 10 }}>{t("add_visit")}</Link>
          </section>
        ) : (
          <>
            <div className="c-list">
              {[...days.values()].map((entries) => (
                <section key={entries[0].id} className="c-entry">
                  <h2 className="c-entry__day" style={{ textTransform: "none" }}>
                    {capitalize(dayLabel.format(new Date(entries[0].at)))}
                  </h2>
                  {entries.map((entry) => <Entry key={entry.id} entry={entry} pendingLabel={t("pending")} />)}
                </section>
              ))}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, paddingTop: 18 }}>
              <p className="c-soft">{t("missing_visit")}</p>
              <Link href="/sumar-visita" className="c-btn c-btn--outline">{t("add_visit")}</Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Entry({ entry, pendingLabel }: { entry: ActivityLedgerEntry; pendingLabel: string }) {
  // The ledger reports the signed change as `delta`; older responses only had `points`.
  const delta = (entry as ActivityLedgerEntry & { delta?: number }).delta ?? entry.points;
  const detail = [
    entry.sub,
    typeof entry.amount_clp === "number" ? `$${entry.amount_clp.toLocaleString("es-CL")}` : null,
    entry.state === "pending" ? pendingLabel : null
  ].filter(Boolean);
  return (
    <div className="c-entry__row">
      <div>
        <strong>{entry.label}</strong>
        {detail.length > 0 && <span className="c-soft c-small">{detail.join(" · ")}</span>}
      </div>
      <span className={`c-num${delta < 0 || entry.state === "pending" ? " c-soft" : ""}`} style={{ whiteSpace: "nowrap" }}>
        {signedPoints(delta)}
      </span>
    </div>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
