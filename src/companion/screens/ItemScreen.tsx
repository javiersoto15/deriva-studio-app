"use client";

import { useTranslations } from "next-intl";

import {
  ItemBackLink,
  ItemBodyFallback,
  ItemDescription,
  ItemRoom,
  ItemSaveButton,
  useItemPhoto
} from "../../../app/(companion)/carta/[id]/_components/ItemActions";
import { OriginPriceList, itemPriceLabel } from "../../../app/(companion)/carta/[id]/_components/OriginPriceList";
import type { ItemDetail } from "../../api/hooks";
import { LoadProblem } from "../ui/LoadProblem";
import { Paper } from "../ui/Planes";

export type ScreenProblem = { paused: boolean; onRetry: () => void };

/** One item of the carta. `item` undefined means loading, unless `problem` says it failed. */
export function ItemScreen({
  itemId,
  item,
  problem
}: {
  itemId: string;
  item: ItemDetail | undefined;
  problem?: ScreenProblem;
}) {
  const t = useTranslations("menu");
  const photo = useItemPhoto(itemId);
  return (
    <div className="c-ground">
      <main className={`c-screen c-screen--tabs${photo ? " c-screen--beside" : ""}`}>
        <ItemRoom itemId={itemId} kicker={t("title")} name={item?.name}>
          <ItemBackLink />
          <ItemSaveButton itemId={itemId} />
        </ItemRoom>
        <Paper>
          {item ? <ItemBody itemId={itemId} item={item} titled={photo} /> : problem ? <LoadProblem {...problem} /> : <ItemBodyFallback />}
        </Paper>
      </main>
    </div>
  );
}

function ItemBody({ itemId, item, titled }: { itemId: string; item: ItemDetail; /** The Room has the photo, so the name belongs here. */ titled: boolean }) {
  const t = useTranslations("menu");
  const spec = item.spec ?? [];
  const origins = item.origin_options ?? [];
  const price = itemPriceLabel(item.price_clp, origins, t("price_from"));

  return (
    <>
      {titled ? (
        <div className="c-title-row">
          <h1 className="c-h1 c-h1--item">{item.name}</h1>
          {price ? <span className="c-num c-price">{price}</span> : null}
        </div>
      ) : price ? (
        <p className="c-num c-price"><span className="sr-only">{t("price")} </span>{price}</p>
      ) : null}
      <ItemDescription itemId={itemId} size={item.size_note} />

      {spec.length > 0 ? (
        <dl className="c-facts" style={{ marginTop: 20 }}>
          {spec.map((row) => (
            <div key={row.label}><dt className="c-soft">{row.label}</dt><dd>{row.value}</dd></div>
          ))}
        </dl>
      ) : null}

      <OriginPriceList origins={origins} label={t("origins")} defaultMarker={t("default_origin")} />

      {item.allergens ? (
        <section className="c-section" style={{ paddingTop: 24 }}>
          <h2 className="c-kicker">{t("contains")}</h2>
          {item.allergens.length > 0 ? (
            <ul className="c-wrap">{item.allergens.map((name) => <li key={name} className="c-tag">{name}</li>)}</ul>
          ) : (
            <p className="c-soft">{t("no_allergens")}</p>
          )}
        </section>
      ) : null}

      {item.barista_note ? (
        <section className="c-section" style={{ paddingTop: 24 }}>
          <h2 className="c-kicker">{t("barista_note")}</h2>
          <p className="c-well">{item.barista_note}</p>
        </section>
      ) : null}
    </>
  );
}
