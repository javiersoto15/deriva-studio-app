"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { BackGlyph, HeartGlyph } from "../../../../../src/companion/ui/Glyphs";
import { useActiveBackendLocale } from "../../../../../src/i18n/use-active-locale";
import {
  useAddFavorite,
  useCompanionMenu,
  useCurrentMember,
  useFavorites,
  useRemoveFavorite,
  type PublicMenuItem
} from "../../../../../src/api/hooks";

export function ItemBackLink() {
  const t = useTranslations("menu");
  return <Link href="/carta" className="c-back"><BackGlyph />{t("back")}</Link>;
}

/** The photo and description live in the menu payload, already cached by Carta. */
function useMenuItem(itemId: string): PublicMenuItem | undefined {
  const menu = useCompanionMenu(useActiveBackendLocale());
  return useMemo(() => {
    for (const section of menu.data?.sections ?? []) {
      const items = [...(section.items ?? []), ...(section.subgroups ?? []).flatMap((group) => group.items ?? [])];
      const match = items.find((item) => item?.id === itemId);
      if (match) return match;
    }
    return undefined;
  }, [menu.data, itemId]);
}

export function ItemPhoto({ itemId }: { itemId: string }) {
  const item = useMenuItem(itemId);
  if (!item?.image_url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={item.image_url} alt="" className="c-photo c-photo--item c-swap" />
  );
}

export function ItemDescription({ itemId }: { itemId: string }) {
  const t = useTranslations("today");
  const item = useMenuItem(itemId);
  if (!item) return null;
  return (
    <>
      {item.author ? <p className="c-soft" style={{ paddingTop: 6 }}>{t("author_by")} {item.author}</p> : null}
      {item.description ? <p style={{ paddingTop: 10 }}>{item.description}</p> : null}
    </>
  );
}

// The authenticated member id comes from /me; the existing favorites endpoint
// validates the actor before the saved list is refreshed.
export function ItemSaveButton({ itemId }: { itemId: string }) {
  const t = useTranslations("menu");
  const member = useCurrentMember();
  const favorites = useFavorites();
  const add = useAddFavorite();
  const remove = useRemoveFavorite();
  const [failed, setFailed] = useState(false);
  const saved = favorites.data?.saved.some((favorite) => favorite.id === itemId) ?? false;
  const pending = add.isPending || remove.isPending;
  const ready = Boolean(member.data?.id && favorites.data && !pending);

  async function toggleFavorite() {
    const memberId = member.data?.id;
    if (!memberId || !favorites.data || pending) return;
    setFailed(false);
    try {
      if (saved) await remove.mutateAsync(itemId);
      else await add.mutateAsync({ memberId, itemId });
    } catch {
      setFailed(true);
    }
  }

  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className="c-save"
        disabled={!ready}
        aria-pressed={saved}
        aria-busy={pending}
        onClick={() => void toggleFavorite()}
      >
        <HeartGlyph filled={saved} />
        {t(saved ? "saved" : "save")}
      </button>
      {failed ? <p role="alert" className="c-error c-save__error">{t("save_error")}</p> : null}
    </div>
  );
}

export function ItemBodyFallback() {
  const t = useTranslations("menu");
  return (
    <div className="c-late" aria-busy="true" style={{ paddingTop: 12 }}>
      <p className="sr-only" role="status">{t("item_loading")}</p>
      <span className="c-skel c-photo c-photo--item" />
      <span className="c-skel" style={{ width: "70%", height: 32, marginTop: 18 }} />
      <span className="c-skel" style={{ width: "40%", height: 18, marginTop: 12 }} />
    </div>
  );
}
