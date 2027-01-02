"use client";

import { NextIntlClientProvider } from "next-intl";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";

import enMessages from "./messages/en.json";
import esMessages from "./messages/es.json";
import ptMessages from "./messages/pt-BR.json";
import { LOCALE_COOKIE, defaultLocale, isLocale, toBackendLocale, type Locale } from "./locale";

// Statically bundled so locale selection is synchronous — no async import, no
// flash. The chrome message set is small (a few hundred strings × 3 locales).
const MESSAGES: Record<Locale, Record<string, unknown>> = {
  es: esMessages,
  en: enMessages,
  "pt-BR": ptMessages
};

// The server reads the cookie. The installed app runs on a custom scheme where
// cookies may not persist, so the choice is also kept in local storage.
function readLocale(): Locale {
  if (typeof document === "undefined") return defaultLocale;
  for (const part of document.cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === LOCALE_COOKIE) {
      const value = decodeURIComponent(rest.join("="));
      if (isLocale(value)) return value;
    }
  }
  try {
    const stored = localStorage.getItem(LOCALE_COOKIE);
    if (isLocale(stored)) return stored;
  } catch {
    // Storage unavailable: stay in the default.
  }
  return defaultLocale;
}

let chosen: Locale | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Changes the app language now and for the next visits. */
export function setCompanionLocale(next: Locale) {
  chosen = next;
  document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  try {
    localStorage.setItem(LOCALE_COOKIE, next);
  } catch {
    // The choice still holds while the app is open.
  }
  listeners.forEach((listener) => listener());
}

// Client-side next-intl provider for the companion surface. Reading the cookie
// on the client (instead of in the server layout) keeps the companion layout
// PPR-prerenderable — a server cookie read there would abort PPR for the whole
// subtree. Hydration uses the default, like the server HTML, and React then
// switches to the stored locale. The native client has no server HTML, so it
// starts in the stored locale.
export function CompanionLocaleProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, () => chosen ?? readLocale(), () => defaultLocale);
  useEffect(() => {
    document.documentElement.lang = toBackendLocale(locale);
  }, [locale]);
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={MESSAGES[locale]}
      timeZone="America/Santiago"
    >
      {children}
    </NextIntlClientProvider>
  );
}
