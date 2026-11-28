import type { PublicMenuView } from "../../../../src/api/server";
import type { Locale } from "../../../../src/i18n/locale";

// "Granos en barra hoy" — the view-only bean shelf (Paper p-J-0 row "Granos B3 ·
// solo vista", founder-approved 2026-11-27). It shows which beans the bar has,
// driven by Barra stock. It is NOT a selector: no picking, no ordering. Decision
// layer only (CartaA imports a CSS module, which node:test can't load), covered
// by tests/menu/beans-on-bar.test.ts.
//
// The backend owns membership, order, copy and stock status (paused beans are
// never sent; kg never leaves the backend). This file only drops beans that
// can't be shown properly and counts what's on the bar.

// Draft contract, agreed with the backend thread on 2026-11-27. Local until the
// backend ships `beans` on /public/menu and `npm run api:types` picks up
// `PublicMenuBean` — then delete this type and import the generated one.
export type PublicMenuBean = {
  id: string;
  name: string;
  /** One display string, already localized: "Etiopía · Yirgacheffe". */
  origin: string;
  description: string;
  notes: string[];
  stock_status: "in_stock" | "out_of_stock" | "unknown";
  process?: string;
  variety?: string;
  /** Free text; ranges allowed ("1.700–2.200 msnm"). */
  altitude?: string;
  harvest?: string;
  /** Localized drink names the bean is served in, from Stock menu-links. */
  served_in?: string[];
};

type MenuWithBeans = PublicMenuView & { beans?: PublicMenuBean[] };

export type ShelfBean = {
  id: string;
  name: string;
  origin: string;
  description: string;
  notes: string[];
  soldOut: boolean;
  /** Ficha facts, in display order, only the ones the backend sent. */
  facts: { key: BeanFactKey; value: string }[];
  servedIn: string[];
};

export type BeanFactKey = "variety" | "altitude" | "process" | "harvest";
const FACT_ORDER: BeanFactKey[] = ["variety", "altitude", "process", "harvest"];

export type BeanShelf = {
  beans: ShelfBean[];
  /** Beans not sold out ("unknown" counts as on the bar). */
  available: number;
};

function clean(value: string | undefined | null): string {
  return (value ?? "").trim();
}

// Every public bean carries origin, name, description and notes (founder rule,
// 2026-11-27). A bean missing any of them is incomplete in Stock, so it stays
// off the shelf instead of rendering a half-empty card.
export function resolveBeanShelf(menu: PublicMenuView): BeanShelf {
  const raw = (menu as MenuWithBeans).beans ?? [];
  const beans: ShelfBean[] = [];

  for (const bean of raw) {
    const name = clean(bean.name);
    const origin = clean(bean.origin);
    const description = clean(bean.description);
    const notes = (bean.notes ?? []).map(clean).filter(Boolean);
    if (!name || !origin || !description || notes.length === 0) continue;

    const facts = FACT_ORDER.flatMap((key) => {
      const value = clean(bean[key]);
      return value ? [{ key, value }] : [];
    });

    beans.push({
      id: bean.id,
      name,
      origin,
      description,
      notes,
      soldOut: bean.stock_status === "out_of_stock",
      facts,
      servedIn: (bean.served_in ?? []).map(clean).filter(Boolean)
    });
  }

  return { beans, available: beans.filter((b) => !b.soldOut).length };
}

// The bags ("Café para llevar") get the same shelf, retitled. Matched by the
// backend subgroup id; if it ever changes, the bags simply lose the shelf.
export const BAGS_SUBGROUP_ID = "cafe-para-llevar";

// UI chrome only — bean names, origins, descriptions, notes and drink names
// come from the backend verbatim. Local dictionary for the same reason as
// start-here.ts (no NextIntlClientProvider in the landing group).
type BeanShelfCopy = {
  title: string;
  bagsTitle: string;
  lede: string;
  count: (available: number, total: number) => string;
  viewFicha: string;
  soldOut: string;
  servedIn: string;
  facts: Record<BeanFactKey, string>;
};

export const BEAN_SHELF_COPY: Record<Locale, BeanShelfCopy> = {
  es: {
    title: "Granos en barra hoy",
    bagsTitle: "Origen para tu bolsa",
    lede: "Lo que está moliendo la barra hoy. Cambia con el stock.",
    count: (a, t) => `${a} de ${t}`,
    viewFicha: "Ver ficha",
    soldOut: "Se acabó",
    servedIn: "Lo servimos en",
    facts: { variety: "Variedad", altitude: "Altura", process: "Proceso", harvest: "Cosecha" }
  },
  en: {
    title: "Beans on the bar today",
    bagsTitle: "Origin for your bag",
    lede: "What the bar is grinding today. It changes with stock.",
    count: (a, t) => `${a} of ${t}`,
    viewFicha: "See details",
    soldOut: "Sold out",
    servedIn: "We serve it in",
    facts: { variety: "Variety", altitude: "Altitude", process: "Process", harvest: "Harvest" }
  },
  "pt-BR": {
    title: "Grãos na barra hoje",
    bagsTitle: "Origem para o seu pacote",
    lede: "O que a barra está moendo hoje. Muda com o estoque.",
    count: (a, t) => `${a} de ${t}`,
    viewFicha: "Ver ficha",
    soldOut: "Esgotado",
    servedIn: "Servimos em",
    facts: { variety: "Variedade", altitude: "Altitude", process: "Processo", harvest: "Colheita" }
  }
};
