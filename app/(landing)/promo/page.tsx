import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { DerivaImage } from "../../../src/components/landing/DerivaImage";
import { TGC_EVENTO, TGC_SHOP, TGC_TERMS } from "../../../src/lib/tgc-promo";
import { LogoLockup } from "../../../src/ui/LogoLockup";
import { ClaimForm } from "./ClaimForm";
import "./promo.css";

// /promo?evento=tgc — the QR on the Trading Fest flyer (printed; the URL is
// load-bearing, never rename). Continues the flyer in the marketing system:
// dark ground, Bricolage 800 headline with an ochre second line, IBM Plex Mono
// for place and hours, sage § as the single green moment, the house photo.
//
// References (Paper page "Promo · TGC"): Allbirds offer modal (offer headline
// over the brand, one email field, full-width pill), Kitchen.co / Officevibe
// (one field + reassurance line under the button), Lovable "How it works"
// (conditions as a short list), Navan / Kitchen.co "check your inbox" (echo
// the address + spam tip), Wrike (inline field error).

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "800"],
  variable: "--font-bricolage",
  display: "swap"
});

export const metadata: Metadata = {
  title: "Tu café va por nosotros",
  description:
    "Déjanos tu correo y te enviamos un código para un café gratis en Deriva Coffee Studio, Magnere 1570, Providencia.",
  robots: { index: false, follow: false }
};

type SearchParams = Promise<{ evento?: string | string[] }>;

export default function PromoPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className={`pr ${bricolage.variable}`}>
      <div className="pr-col">
        <header className="pr-mast">
          <LogoLockup
            isotipo={36}
            wordmarkSize={22}
            wordmarkLine={22}
            subSize={7}
            gap={10}
            isotipoColor="#F4EDE6"
            wordmarkColor="#F4EDE6"
          />
          <p className="pr-mast__place">
            Magnere 1570 · Local 105
            <br />
            Providencia · Santiago
          </p>
        </header>

        <Suspense fallback={<div className="pr-hero" aria-busy="true" />}>
          <Offer searchParams={searchParams} />
        </Suspense>

        <footer className="pr-foot">
          <p>
            {TGC_SHOP.street} · {TGC_SHOP.commune}
          </p>
          <p>{TGC_SHOP.hours}</p>
        </footer>
      </div>

      <figure className="pr-photo">
        <DerivaImage
          slug="interior"
          alt="El interior de Deriva Coffee Studio en Magnere 1570"
          sizes="(min-width: 960px) 50vw, 100vw"
          className="pr-photo__img"
          fill
        />
        <figcaption className="pr-photo__cap">La casa · Magnere 1570</figcaption>
      </figure>
    </main>
  );
}

async function Offer({ searchParams }: { searchParams: SearchParams }) {
  const { evento } = await searchParams;
  const value = Array.isArray(evento) ? evento[0] : evento;

  if ((value ?? "").trim().toLowerCase() !== TGC_EVENTO) {
    return (
      <section className="pr-hero" aria-labelledby="pr-title">
        <p className="pr-kicker">§ Deriva Coffee Studio</p>
        <h1 id="pr-title" className="pr-title">
          Este código no tiene
          <span className="pr-title__accent"> una promoción activa.</span>
        </h1>
        <p className="pr-deck">
          Igual te esperamos con café de especialidad en {TGC_SHOP.street},{" "}
          {TGC_SHOP.commune}.
        </p>
        <Link className="pr-link" href="/menu">
          Ver la carta →
        </Link>
      </section>
    );
  }

  return (
    <>
      <section className="pr-hero" aria-labelledby="pr-title">
        <p className="pr-kicker">§ Trading Fest · Café de regalo</p>
        <h1 id="pr-title" className="pr-title">
          Tu café va
          <span className="pr-title__accent"> por nosotros.</span>
        </h1>
        <p className="pr-deck">
          Déjanos tu correo y te enviamos un código para canjear un café en nuestra
          cafetería de Providencia.
        </p>
        <ClaimForm />
      </section>

      <section className="pr-terms" aria-labelledby="pr-terms-title">
        <h2 id="pr-terms-title" className="pr-label">
          Condiciones
        </h2>
        <ol className="pr-terms__list">
          {TGC_TERMS.map((term, i) => (
            <li key={term}>
              <span className="pr-terms__n" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              {term}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
