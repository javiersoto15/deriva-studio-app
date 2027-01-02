// Member copy for choosing between purchase feedback and a general review.
// Kept out of src/i18n/messages while those files are being rewritten; the
// shape matches so it can move there later. All three languages are complete.

export type FeedbackLocale = "es" | "en" | "pt-BR";

export type FeedbackCopy = {
  loading: string;
  chooserLabel: string;
  purchaseTitle: (when: string) => string;
  purchaseSub: string;
  generalTitle: string;
  generalSub: string;
  morePurchases: (count: number) => string;
  notEligible: string;
  loadFailed: string;
  retry: string;
  orderRating: string;
  commentLabel: string;
  optional: string;
  commentPlaceholder: string;
  privateNote: string;
  submitOrder: string;
  sending: string;
  ratingRequired: string;
  tooLong: (max: number) => string;
  unavailable: string;
  alreadySent: string;
  failed: string;
  sentEyebrow: string;
  sentTitle: string;
  factPurchase: string;
  factAmount: string;
  factRating: string;
  ratingValue: (rating: number) => string;
  yourComment: string;
  another: string;
};

const COPY: Record<FeedbackLocale, FeedbackCopy> = {
  es: {
    loading: "Buscando tus compras…",
    chooserLabel: "¿Sobre qué quieres opinar?",
    purchaseTitle: (when) => `Compra del ${when}`,
    purchaseSub: "Privada, solo para el equipo",
    generalTitle: "Mi visita en general",
    generalSub: "Reseña que revisamos antes de publicar",
    morePurchases: (count) => (count === 1 ? "Ver 1 compra más" : `Ver ${count} compras más`),
    notEligible: "Esa compra ya no se puede calificar: puede que ya hayas opinado sobre ella o que todavía no esté confirmada. Puedes elegir otra o dejar una reseña de tu visita.",
    loadFailed: "No pudimos cargar tus compras. Puedes dejar una reseña de tu visita o volver a intentar.",
    retry: "Volver a intentar",
    orderRating: "¿Cómo estuvo esta compra?",
    commentLabel: "¿Quieres contarnos algo más?",
    optional: "Opcional",
    commentPlaceholder: "Lo que pediste, la atención, la espera…",
    privateNote: "Va directo al equipo de Deriva. No se publica.",
    submitOrder: "Enviar al equipo",
    sending: "Enviando…",
    ratingRequired: "Elige una nota del 1 al 5.",
    tooLong: (max) => `El comentario no puede pasar de ${max.toLocaleString("es-CL")} caracteres.`,
    unavailable: "Esta compra ya no se puede calificar. Lo que escribiste sigue aquí, pero no se envió.",
    alreadySent: "Ya tenemos tu opinión sobre esta compra. Solo se guarda una por compra.",
    failed: "No pudimos confirmar que llegó. Lo que escribiste sigue aquí; inténtalo otra vez.",
    sentEyebrow: "Enviada al equipo",
    sentTitle: "Gracias. Ya la tenemos.",
    factPurchase: "Compra",
    factAmount: "Monto",
    factRating: "Tu nota",
    ratingValue: (rating) => `${rating} de 5`,
    yourComment: "Tu comentario",
    another: "Opinar sobre otra compra"
  },
  en: {
    loading: "Finding your purchases…",
    chooserLabel: "What would you like to tell us about?",
    purchaseTitle: (when) => `Purchase on ${when}`,
    purchaseSub: "Private, for the team only",
    generalTitle: "My visit in general",
    generalSub: "A review we check before publishing",
    morePurchases: (count) => (count === 1 ? "Show 1 more purchase" : `Show ${count} more purchases`),
    notEligible: "That purchase can no longer be rated: you may have already rated it, or it is not confirmed yet. You can pick another one or review your visit.",
    loadFailed: "We couldn't load your purchases. You can review your visit or try again.",
    retry: "Try again",
    orderRating: "How was this purchase?",
    commentLabel: "Anything else you'd like to tell us?",
    optional: "Optional",
    commentPlaceholder: "What you ordered, the service, the wait…",
    privateNote: "It goes straight to the Deriva team. It is not published.",
    submitOrder: "Send to the team",
    sending: "Sending…",
    ratingRequired: "Choose a rating from 1 to 5.",
    tooLong: (max) => `The comment can't be longer than ${max.toLocaleString("en")} characters.`,
    unavailable: "This purchase can no longer be rated. What you wrote is still here, but it was not sent.",
    alreadySent: "We already have your feedback on this purchase. Only one is kept per purchase.",
    failed: "We couldn't confirm it arrived. What you wrote is still here; please try again.",
    sentEyebrow: "Sent to the team",
    sentTitle: "Thank you. We have it.",
    factPurchase: "Purchase",
    factAmount: "Amount",
    factRating: "Your rating",
    ratingValue: (rating) => `${rating} out of 5`,
    yourComment: "Your comment",
    another: "Rate another purchase"
  },
  "pt-BR": {
    loading: "Buscando suas compras…",
    chooserLabel: "Sobre o que você quer opinar?",
    purchaseTitle: (when) => `Compra de ${when}`,
    purchaseSub: "Privada, só para a equipe",
    generalTitle: "Minha visita em geral",
    generalSub: "Avaliação que revisamos antes de publicar",
    morePurchases: (count) => (count === 1 ? "Ver mais 1 compra" : `Ver mais ${count} compras`),
    notEligible: "Essa compra não pode mais ser avaliada: talvez você já tenha opinado sobre ela ou ela ainda não esteja confirmada. Você pode escolher outra ou avaliar sua visita.",
    loadFailed: "Não conseguimos carregar suas compras. Você pode avaliar sua visita ou tentar de novo.",
    retry: "Tentar de novo",
    orderRating: "Como foi esta compra?",
    commentLabel: "Quer nos contar mais alguma coisa?",
    optional: "Opcional",
    commentPlaceholder: "O que você pediu, o atendimento, a espera…",
    privateNote: "Vai direto para a equipe da Deriva. Não é publicada.",
    submitOrder: "Enviar para a equipe",
    sending: "Enviando…",
    ratingRequired: "Escolha uma nota de 1 a 5.",
    tooLong: (max) => `O comentário não pode passar de ${max.toLocaleString("pt-BR")} caracteres.`,
    unavailable: "Esta compra não pode mais ser avaliada. O que você escreveu continua aqui, mas não foi enviado.",
    alreadySent: "Já temos sua opinião sobre esta compra. Só guardamos uma por compra.",
    failed: "Não conseguimos confirmar que chegou. O que você escreveu continua aqui; tente de novo.",
    sentEyebrow: "Enviada para a equipe",
    sentTitle: "Obrigado. Já está com a gente.",
    factPurchase: "Compra",
    factAmount: "Valor",
    factRating: "Sua nota",
    ratingValue: (rating) => `${rating} de 5`,
    yourComment: "Seu comentário",
    another: "Opinar sobre outra compra"
  }
};

const toLocale = (locale: string | undefined): FeedbackLocale => (locale === "en" ? "en" : locale === "pt" || locale === "pt-BR" ? "pt-BR" : "es");

/** Accepts the UI locale ("es") or the backend one ("es-CL"); unknown values read as Spanish. */
export function feedbackCopy(locale: string | undefined): FeedbackCopy {
  return COPY[toLocale(locale)];
}

const TAGS: Record<FeedbackLocale, string> = { es: "es-CL", en: "en-GB", "pt-BR": "pt-BR" };

/** Day and time of a purchase as the studio's clock read it. */
export function purchaseWhen(iso: string, locale: string | undefined): string {
  return new Intl.DateTimeFormat(TAGS[toLocale(locale)], {
    timeZone: "America/Santiago",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date(iso));
}

export const purchaseAmount = (clp: number) => `$${clp.toLocaleString("es-CL")}`;
