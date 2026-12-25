import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { getCachedPublicMenu, getLivePublicMenuView } from "../../../src/api/server";
import { currentMenu, readSavedCarta, type CachedPublicMenu } from "../../../src/api/public-menu-freshness";
import { SiteNav } from "../../../src/components/landing/SiteNav";
import { MENU_URL, SITE_NAME } from "../../../src/seo/local-business";
import { buildMenuGraph } from "../../../src/seo/menu-schema";
import { staleEntranceCss } from "./_components/carta-a/entrance-slots";
import { CartaUnavailable } from "./_components/CartaUnavailable";
import { CartaWithLiveMenu, LiveMenu } from "./_components/CartaWithLiveMenu";
import { bricolage } from "./_components/font";
import { RequestCarta, type MenuSearchParams } from "./_components/RequestCarta";

export const metadata: Metadata = {
  title: "Carta de café de especialidad en Providencia",
  description:
    "Carta de Deriva Coffee Studio en Providencia, Santiago: café de especialidad, desayunos y brunch, almuerzos con Menú Ejecutivo, onces y pastelería.",
  alternates: { canonical: MENU_URL },
  openGraph: {
    title: "Carta de café de especialidad en Providencia · Deriva Coffee Studio",
    description:
      "Café de especialidad, desayunos, brunch, almuerzos con Menú Ejecutivo, onces y pastelería en Magnere 1570.",
    url: MENU_URL,
    type: "website"
  }
};

// Streams today's stock, prices and picks into the carta already on screen.
async function LiveMenuStream({ cached }: { cached: CachedPublicMenu }) {
  await connection();
  const menu = await getLivePublicMenuView();
  const at = Date.now();
  const staleCss = staleEntranceCss(cached.menu, currentMenu(cached, { menu, at }));
  return (
    <>
      {menu ? (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildMenuGraph(menu, true)) }}
        />
      ) : null}
      <LiveMenu menu={menu} at={at} staleCss={staleCss} />
    </>
  );
}

// The live public /menu, for Spanish visitors at the entrance; middleware sends
// everyone else to ./en-vivo. The prerendered shell already holds the last good
// carta, so it paints from the edge; the live read follows in the same response.
export default async function MenuPage({ searchParams }: { searchParams: MenuSearchParams }) {
  const cached = await readSavedCarta(getCachedPublicMenu, connection);
  return (
    <>
      <SiteNav active="carta" variant="solid" brand={SITE_NAME} />
      <main className={`menu-page menu-page--with-nav ${bricolage.variable}`}>
        {cached === "unavailable" ? (
          <CartaUnavailable />
        ) : cached ? (
          <CartaWithLiveMenu cached={cached}>
            <Suspense fallback={null}>
              <LiveMenuStream cached={cached} />
            </Suspense>
          </CartaWithLiveMenu>
        ) : (
          <RequestCarta searchParams={searchParams} />
        )}
      </main>
    </>
  );
}
