"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";

import { BackGlyph, HeartGlyph } from "../../../../../src/companion/ui/Glyphs";
import { Room } from "../../../../../src/companion/ui/Planes";
import { useMenuItems } from "../../../../../src/companion/ui/use-menu-item";
import {
  useAddFavorite,
  useCurrentMember,
  useFavorites,
  useRemoveFavorite
} from "../../../../../src/api/hooks";

export function ItemBackLink() {
  const t = useTranslations("menu");
  return <Link href="/carta" className="c-disc" aria-label={t("back")}><BackGlyph /></Link>;
}

/** The photo fills the Room. Without one the Room carries the name instead. */
export function ItemRoom({ itemId, kicker, name, children }: { itemId: string; kicker?: string; name?: string; children: ReactNode }) {
  const { items, loading } = useMenuItems();
  const photo = items.get(itemId)?.image_url;
  if (!photo && !loading && name) {
    return (
      <Room nav={children} className="c-room--plain">
        {kicker ? <p className="c-kicker">{kicker}</p> : null}
        <h1 className="c-h1">{name}</h1>
      </Room>
    );
  }
  return (
    <header className="c-room c-room--item">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" className="c-room__photo c-swap" /> : null}
      <div className="c-room__in"><div className="c-room__nav">{children}</div></div>
    </header>
  );
}

/** True once it is settled that the Room shows a photo, or still may. */
export function useItemPhoto(itemId: string): boolean {
  const { items, loading } = useMenuItems();
  return loading || Boolean(items.get(itemId)?.image_url);
}

export function ItemDescription({ itemId, size }: { itemId: string; size?: string }) {
  const t = useTranslations("today");
  const item = useMenuItems().items.get(itemId);
  const facts = [size, item?.author ? `${t("author_by")} ${item.author}` : null].filter(Boolean).join(" · ");
  return (
    <>
      {facts ? <p className="c-soft" style={{ paddingTop: 6 }}>{facts}</p> : null}
      {item?.description ? <p style={{ paddingTop: 10 }}>{item.description}</p> : null}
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
        className="c-disc"
        disabled={!ready}
        aria-pressed={saved}
        aria-label={t(saved ? "saved" : "save")}
        aria-busy={pending}
        onClick={() => void toggleFavorite()}
      >
        <HeartGlyph filled={saved} />
      </button>
      {failed ? <p role="alert" className="c-error c-save__error">{t("save_error")}</p> : null}
    </div>
  );
}

export function ItemBodyFallback() {
  const t = useTranslations("menu");
  return (
    <div className="c-late" aria-busy="true">
      <p className="sr-only" role="status">{t("item_loading")}</p>
      <span className="c-skel" style={{ width: "70%", height: 32 }} />
      <span className="c-skel" style={{ width: "40%", height: 18, marginTop: 12 }} />
      <span className="c-skel" style={{ height: 148, marginTop: 24, borderRadius: 20 }} />
    </div>
  );
}
