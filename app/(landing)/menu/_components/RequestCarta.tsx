import { Suspense } from "react";

import { getLivePublicMenuView } from "../../../../src/api/server";
import { getActiveBackendLocale, getActiveLocale } from "../../../../src/i18n/server";
import { buildMenuGraph } from "../../../../src/seo/menu-schema";
import { CartaA } from "./carta-a/CartaA";
import { CartaASkeleton } from "./carta-a/CartaASkeleton";
import { parseView } from "./carta-a/doors";
import { CartaUnavailable } from "./CartaUnavailable";

export type MenuSearchParams = Promise<{ puerta?: string | string[] }>;

async function CartaContent({ searchParams }: { searchParams: MenuSearchParams }) {
  const [uiLocale, backendLocale, params] = await Promise.all([
    getActiveLocale(),
    getActiveBackendLocale(),
    searchParams
  ]);
  const puerta = Array.isArray(params.puerta) ? params.puerta[0] : params.puerta;
  const menu = await getLivePublicMenuView({ locale: backendLocale });
  if (!menu) return <CartaUnavailable />;
  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildMenuGraph(menu, true)) }}
      />
      <CartaA menu={menu} locale={uiLocale} initialView={parseView(puerta)} />
    </>
  );
}

// The carta rendered whole at request time, in the visitor's language and view.
// The skeleton paints the cream ground and the four roast bands in the
// prerendered shell, so the doors don't jump in when the menu lands.
export function RequestCarta({ searchParams }: { searchParams: MenuSearchParams }) {
  return (
    <Suspense fallback={<CartaASkeleton />}>
      <CartaContent searchParams={searchParams} />
    </Suspense>
  );
}
