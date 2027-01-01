"use client";

import { useTranslations } from "next-intl";

import {
  ItemBackLink,
  ItemBodyFallback,
  ItemDescription,
  ItemPhoto,
  ItemSaveButton
} from "../../../app/(companion)/carta/[id]/_components/ItemActions";
import { ItemPriceRow, OriginPriceList } from "../../../app/(companion)/carta/[id]/_components/OriginPriceList";
import type { ItemDetail } from "../../api/hooks";
import { LoadProblem } from "../ui/LoadProblem";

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
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <header className="c-head">
          <ItemBackLink />
          <ItemSaveButton itemId={itemId} />
        </header>
        {item ? <ItemBody itemId={itemId} item={item} /> : problem ? <LoadProblem {...problem} /> : <ItemBodyFallback />}
      </main>
    </div>
  );
}

function ItemBody({ itemId, item }: { itemId: string; item: ItemDetail }) {
  const t = useTranslations("menu");
  const spec = item.spec ?? [];
  const origins = item.origin_options ?? [];

  return (
    <>
      <ItemPhoto itemId={itemId} />
      <h1 className="c-h1" style={{ paddingTop: 16 }}>{item.name}</h1>
      {item.size_note ? <p className="c-soft" style={{ paddingTop: 6 }}>{item.size_note}</p> : null}
      <ItemDescription itemId={itemId} />

      <div style={{ paddingTop: 20 }}>
        <ItemPriceRow priceClp={item.price_clp} origins={origins} label={t("price")} fromPrefix={t("price_from")} />
        {spec.length > 0 ? (
          <dl className="c-facts">
            {spec.map((row) => (
              <div key={row.label}><dt className="c-soft">{row.label}</dt><dd>{row.value}</dd></div>
            ))}
          </dl>
        ) : null}
      </div>

      <OriginPriceList origins={origins} label={t("origins")} defaultMarker={t("default_origin")} />

      {item.allergens ? (
        <section className="c-section">
          <h2 className="c-h3">{t("contains")}</h2>
          <p className="c-soft">{item.allergens.length > 0 ? item.allergens.join(", ") : t("no_allergens")}</p>
        </section>
      ) : null}

      {item.barista_note ? (
        <section className="c-section">
          <h2 className="c-h3">{t("barista_note")}</h2>
          <p>{item.barista_note}</p>
        </section>
      ) : null}
    </>
  );
}
