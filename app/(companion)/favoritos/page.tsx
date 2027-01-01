"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFavorites } from "../../../src/api/hooks";
import { BackGlyph } from "../../../src/companion/ui/Glyphs";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { Paper, Room } from "../../../src/companion/ui/Planes";
import { useMenuItems } from "../../../src/companion/ui/use-menu-item";
import { MenuRow } from "../../../src/ui/MenuRow";

export default function FavoritosPage() {
  const t = useTranslations("favorites");
  const favorites = useFavorites();
  // The saved list has no photos; the carta does.
  const { items } = useMenuItems();
  const saved = favorites.data?.saved ?? [];
  const suggestions = favorites.data?.suggestions ?? [];

  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Room photo={favorites.data && saved.length > 0 ? undefined : "bar"} nav={<Link href="/carta" className="c-back"><BackGlyph />{t("back")}</Link>}>
          <h1 className="c-h1">{t("title")}</h1>
        </Room>
        <Paper>

        {!favorites.data ? (
          favorites.isError || favorites.isPaused ? (
            <LoadProblem paused={favorites.isPaused} onRetry={() => void favorites.refetch()} />
          ) : (
            <div className="c-late" aria-busy="true">
              <p className="sr-only" role="status">{t("loading")}</p>
              <span className="c-skel" style={{ height: 260, borderRadius: 20 }} />
            </div>
          )
        ) : saved.length === 0 ? (
          <div className="c-card c-state">
            <p className="c-soft">{t("empty")}</p>
            <Link href="/carta" className="c-btn c-btn--small" style={{ alignSelf: "flex-start", marginTop: 8 }}>{t("open_menu")}</Link>
          </div>
        ) : (
          <ul className="c-list">
            {saved.map((item) => (
              <li key={item.id}><MenuRow href={`/carta/${item.id}`} name={item.name} spec={item.sub} priceClp={item.price_clp} imageUrl={items.get(item.id)?.image_url} /></li>
            ))}
          </ul>
        )}

        {suggestions.length > 0 ? (
          <section className="c-section" style={{ paddingTop: 32 }} aria-labelledby="suggestions-title">
            <h2 id="suggestions-title" className="c-h2">{t("suggestions")}</h2>
            <ul className="c-list">
              {suggestions.map((item) => (
                <li key={item.id}><MenuRow href={`/carta/${item.id}`} name={item.name} spec={item.sub} imageUrl={items.get(item.id)?.image_url} /></li>
              ))}
            </ul>
          </section>
        ) : null}
        </Paper>
      </main>
    </div>
  );
}
