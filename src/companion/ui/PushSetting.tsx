"use client";

import { useTranslations } from "next-intl";
import { usePushSettings } from "../../api/push-settings";
import { ToggleRow } from "../../ui/Toggle";
import { FormError } from "./Onboarding";

/** Only where notifications can really arrive: nothing shows otherwise. */
export function PushSetting() {
  const t = useTranslations("account");
  const push = usePushSettings();
  if (!push.available) return null;
  return (
    <li aria-busy={push.pending}>
      <ToggleRow
        label={t("push")}
        description={t("push_body")}
        checked={push.enabled}
        onChange={(next) => {
          if (!push.pending) push.setEnabled(next);
        }}
      />
      <span className="sr-only" role="status">{push.pending ? t("push_pending") : ""}</span>
      {push.error && !push.pending ? (
        <div style={{ paddingBottom: 12 }}><FormError>{t(push.reason === "denied" ? "push_denied" : "push_failed")}</FormError></div>
      ) : null}
    </li>
  );
}
