import type { Locale } from "../../i18n/locale";

// Not in the message files: it is shown before the app, and its messages, load.
export const connectionCopy: Record<Locale, { offline: string; slow: string; body: string; address: string; retry: string }> = {
  es: {
    offline: "Estás sin conexión.",
    slow: "Deriva no alcanzó a abrir.",
    body: "Revisa tu internet y vuelve a intentar. Tus puntos siguen en tu cuenta.",
    address: "Estamos en Magnere 1570, Local 105, Providencia.",
    retry: "Volver a intentar"
  },
  en: {
    offline: "You're offline.",
    slow: "Deriva didn't finish opening.",
    body: "Check your connection and try again. Your points are still in your account.",
    address: "We're at Magnere 1570, Local 105, Providencia.",
    retry: "Try again"
  },
  "pt-BR": {
    offline: "Você está sem conexão.",
    slow: "A Deriva não conseguiu abrir.",
    body: "Verifique sua internet e tente de novo. Seus pontos continuam na sua conta.",
    address: "Estamos em Magnere 1570, Local 105, Providencia.",
    retry: "Tentar de novo"
  }
};
