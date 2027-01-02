"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { setCompanionLocale } from "../../i18n/CompanionLocaleProvider";
import { locales, type Locale } from "../../i18n/locale";

// Each language in its own name, so it can be found from any other.
const NAMES: Record<Locale, string> = { es: "Español", en: "English", "pt-BR": "Português" };

export function LanguageChoice() {
  const t = useTranslations("common");
  const current = useLocale();
  const router = useRouter();
  return (
    <div role="group" aria-label={t("language")} className="c-wrap">
      {locales.map((locale) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          className="c-chip"
          aria-pressed={locale === current}
          onClick={() => {
            if (locale === current) return;
            setCompanionLocale(locale);
            // Pages rendered on the server read the cookie. The installed app has none.
            router.refresh?.();
          }}
        >
          {NAMES[locale]}
        </button>
      ))}
    </div>
  );
}
