"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFavorites } from "../../../src/api/hooks";
import { BackGlyph } from "../../../src/companion/ui/Glyphs";
import { LoadProblem } from "../../../src/companion/ui/LoadProblem";
import { MenuRow } from "../../../src/ui/MenuRow";

export default function FavoritosPage() {
  const t = useTranslations("favorites");
  const favorites = useFavorites();
  const saved = favorites.data?.saved ?? [];
  const suggestions = favorites.data?.suggestions ?? [];

  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Link href="/carta" className="c-back"><BackGlyph />{t("back")}</Link>
        <h1 className="c-h1" style={{ padding: "20px 0" }}>{t("title")}</h1>

        {!favorites.data ? (
          favorites.isError || favorites.isPaused ? (
            <LoadProblem paused={favorites.isPaused} onRetry={() => void favorites.refetch()} />
          ) : (
            <div className="c-late c-list" aria-busy="true">
              <p className="sr-only" role="status">{t("loading")}</p>
              {[0, 1, 2].map((row) => (
                <div key={row} className="c-item"><span className="c-skel" style={{ width: "60%", height: 22 }} /></div>
              ))}
            </div>
          )
        ) : saved.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <p className="c-soft">{t("empty")}</p>
            <Link href="/carta" className="c-btn c-btn--small" style={{ alignSelf: "flex-start" }}>{t("open_menu")}</Link>
          </div>
        ) : (
          <ul className="c-list">
            {saved.map((item) => (
              <li key={item.id}><MenuRow href={`/carta/${item.id}`} name={item.name} spec={item.sub} priceClp={item.price_clp} /></li>
            ))}
          </ul>
        )}

        {suggestions.length > 0 ? (
          <section className="c-section" aria-labelledby="suggestions-title">
            <h2 id="suggestions-title" className="c-h2">{t("suggestions")}</h2>
            <ul className="c-list">
              {suggestions.map((item) => (
                <li key={item.id}><MenuRow href={`/carta/${item.id}`} name={item.name} spec={item.sub} /></li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
