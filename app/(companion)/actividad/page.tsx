"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Suspense } from "react";
import { useActivity, type ActivityLedgerEntry } from "../../../src/api/hooks";
import { signedPoints } from "../../../src/companion/points";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { santiagoDay } from "../../../src/lib/santiago";
import { ActivityFrame, ActivityLoading } from "./_components/ActivityFrame";
import { Receipts } from "./_components/Receipts";

// /actividad lists point movements; /actividad?ver=boletas lists receipts. One
// route, so the installed app needs no new one. Reading the query needs a
// Suspense boundary.
export default function ActividadPage() {
  return (
    <Suspense fallback={<ActivityFrame view="movements" photo><ActivityLoading /></ActivityFrame>}>
      <ActivityView />
    </Suspense>
  );
}

function ActivityView() {
  return useSearchParams().get("ver") === "boletas" ? <Receipts /> : <Movements />;
}

function Movements() {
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
    <ActivityFrame view="movements" photo={!data || days.size === 0} review={days.size > 0}>
      {!data ? (
        isError || isPaused ? (
          <LoadProblem paused={isPaused} onRetry={() => void refetch()} />
        ) : (
          <ActivityLoading />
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
    </ActivityFrame>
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
