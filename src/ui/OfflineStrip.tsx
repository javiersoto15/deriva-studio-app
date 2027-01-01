"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

/** Stays up while the device is offline. */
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

  if (online) return null;
  return (
    <div role="status" className="c-strip">
      {t("offline_strip")}
    </div>
  );
}
