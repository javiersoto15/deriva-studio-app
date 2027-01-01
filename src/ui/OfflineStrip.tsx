"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { StatusShade } from "../companion/ui/StatusShade";

/** The top edge of the app: dark under the status bar, and a notice that stays up while offline. */
export function OfflineStrip() {
  const t = useTranslations("status");
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  return (
    <>
      <StatusShade />
      {online ? null : (
        <div role="status" className="c-strip">
          {t("offline_strip")}
        </div>
      )}
    </>
  );
}
