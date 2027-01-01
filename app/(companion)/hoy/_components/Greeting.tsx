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
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h1 className="c-h1">{t(greeting)}{firstName ? `, ${firstName}` : ""}.</h1>
      <p className="c-open c-soft" data-open={now?.open ?? false} style={{ fontSize: 15, minHeight: 22 }}>
        {now ? `${t(now.open ? "open_until" : "closed_now")} · Magnere 1570` : "Magnere 1570"}
      </p>
    </div>
  );
}
