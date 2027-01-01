"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useCurrentMember } from "../../../../src/api/hooks";
import { isOpenNow } from "../../../../src/lib/open-now";

const santiagoHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/Santiago", hour: "numeric", hourCycle: "h23" });

export function Greeting() {
  const t = useTranslations("today");
  const { data } = useCurrentMember();
  // Resolved after hydration, and again when a tab left open comes back.
  const [now, setNow] = useState<{ hour: number; open: boolean } | null>(null);
  useEffect(() => {
    const update = () => {
      const date = new Date();
      setNow({ hour: Number(santiagoHour.format(date)), open: isOpenNow(date) });
    };
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  const greeting = !now ? "hello" : now.hour < 12 ? "morning" : now.hour < 20 ? "afternoon" : "evening";
  const firstName = data?.name?.split(" ")[0];
  return (
    <>
      <p className="c-kicker c-open" style={{ minHeight: 16 }}>
        {now ? <span className="c-dot" data-on={now.open} aria-hidden="true" /> : null}
        <span>
          {now ? `${t(now.open ? "open_until" : "closed_now")} · ` : null}
          <span style={{ whiteSpace: "nowrap" }}>Magnere 1570</span>
        </span>
      </p>
      <h1 className="c-h1">{t(greeting)}{firstName ? `, ${firstName}` : ""}.</h1>
    </>
  );
}
