import { SITE_URL } from "./local-business";

export const ON_WHEELS_URL = `${SITE_URL}/eventos`;
export const ON_WHEELS_TITLE =
  "Barra de café para eventos en Santiago | Deriva On Wheels";
export const ON_WHEELS_DESCRIPTION =
  "Barra móvil de café de especialidad con barista para eventos, celebraciones y encuentros de empresa en Santiago. Incluye montaje y retiro. Cotiza tu fecha.";
export const ON_WHEELS_EMAIL = "hola@derivastudio.cl";
export const ON_WHEELS_WHATSAPP = "https://wa.me/56984520118";

export function buildOnWheelsGraph() {
  const serviceId = `${ON_WHEELS_URL}#servicio`;

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${ON_WHEELS_URL}#webpage`,
        url: ON_WHEELS_URL,
        name: ON_WHEELS_TITLE,
        description: ON_WHEELS_DESCRIPTION,
        inLanguage: "es-CL",
        isPartOf: { "@id": `${SITE_URL}/#website` },
        mainEntity: { "@id": serviceId }
      },
      {
        "@type": "Service",
        "@id": serviceId,
        name: "Deriva On Wheels",
        serviceType: "Barra móvil de café de especialidad para eventos",
        description: ON_WHEELS_DESCRIPTION,
        url: ON_WHEELS_URL,
        provider: { "@id": `${SITE_URL}/#cafe` },
        areaServed: { "@type": "City", name: "Santiago de Chile" }
      }
    ]
  };
}
