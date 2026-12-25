import { SiteNav } from "../../../../src/components/landing/SiteNav";
import { SITE_NAME } from "../../../../src/seo/local-business";
import { bricolage } from "../_components/font";
import { RequestCarta, type MenuSearchParams } from "../_components/RequestCarta";

export { metadata } from "../page";

// /menu for visitors its cached Spanish entrance doesn't fit (EN/PT, `?puerta=`).
// Internal: src/middleware/host.ts rewrites to it; the URL stays /menu.
export default function LiveMenuPage({ searchParams }: { searchParams: MenuSearchParams }) {
  return (
    <>
      <SiteNav active="carta" variant="solid" brand={SITE_NAME} />
      <main className={`menu-page menu-page--with-nav ${bricolage.variable}`}>
        <RequestCarta searchParams={searchParams} />
      </main>
    </>
  );
}
