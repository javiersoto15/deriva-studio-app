"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useActivity, type ActivityLedgerEntry } from "../../../src/api/hooks";
import { signedPoints } from "../../../src/companion/points";
import { BackGlyph } from "../../../src/companion/ui/Glyphs";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { Paper, Room } from "../../../src/companion/ui/Planes";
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
        <Room
          photo={data && days.size > 0 ? undefined : "bar"}
          nav={
            <>
              <Link href="/cartera" className="c-back"><BackGlyph />{t("back")}</Link>
              {days.size > 0 && <Link href="/feedback" className="c-link">{t("share_review")}</Link>}
            </>
          }
        >
          <h1 className="c-h1">{t("title")}</h1>
        </Room>
        <Paper>

        {!data ? (
          isError || isPaused ? (
            <LoadProblem paused={isPaused} onRetry={() => void refetch()} />
          ) : (
            <div className="c-late c-stack" aria-busy="true">
              <p className="sr-only" role="status">{t("loading")}</p>
              {[0, 1, 2].map((row) => <span key={row} className="c-skel" style={{ height: 84, borderRadius: 20 }} />)}
            </div>
          )
        ) : days.size === 0 ? (
          <section className="c-card c-state">
            <h2 className="c-h2">{t("empty_title")}</h2>
            <p className="c-soft">{t("empty_body")}</p>
            <Link href="/sumar-visita" className="c-btn" style={{ marginTop: 10 }}>{t("add_visit")}</Link>
          </section>
        ) : (
          <>
            {[...days.values()].map((entries) => (
              <section key={entries[0].id} className="c-section">
                <h2 className="c-kicker">{capitalize(dayLabel.format(new Date(entries[0].at)))}</h2>
                <ul className="c-list">
                  {entries.map((entry) => <Entry key={entry.id} entry={entry} pendingLabel={t("pending")} />)}
                </ul>
              </section>
            ))}
            <div className="c-stack" style={{ paddingTop: 32 }}>
              <p className="c-soft">{t("missing_visit")}</p>
              <Link href="/sumar-visita" className="c-btn">{t("add_visit")}</Link>
            </div>
          </>
        )}
        </Paper>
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
    <li className="c-entry__row">
      <div>
        <strong>{entry.label}</strong>
        {detail.length > 0 && <span className="c-soft c-small">{detail.join(" · ")}</span>}
      </div>
      <span className={`c-num${delta < 0 || entry.state === "pending" ? " c-soft" : ""}`} style={{ whiteSpace: "nowrap" }}>
        {signedPoints(delta)}
      </span>
    </li>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
