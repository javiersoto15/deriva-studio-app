"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import type { OriginCardView } from "../../api/hooks";
import { BackGlyph } from "../ui/Glyphs";
import { LoadProblem } from "../ui/LoadProblem";
import type { ScreenProblem } from "./ItemScreen";

/** One origin. `origin` undefined means loading, unless `problem` says it failed. */
export function OriginScreen({ origin, problem }: { origin: OriginCardView | undefined; problem?: ScreenProblem }) {
  const t = useTranslations("menu");
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Link href="/carta" className="c-back"><BackGlyph />{t("back")}</Link>
        {origin ? (
          <OriginBody origin={origin} />
        ) : problem ? (
          <LoadProblem {...problem} />
        ) : (
          <div className="c-late" aria-busy="true" style={{ paddingTop: 20 }}>
            <p className="sr-only" role="status">{t("item_loading")}</p>
            <span className="c-skel" style={{ width: "70%", height: 34 }} />
            <span className="c-skel" style={{ height: 88, marginTop: 16 }} />
          </div>
        )}
      </main>
    </div>
  );
}

function OriginBody({ origin }: { origin: OriginCardView }) {
  const t = useTranslations("origin");
  const facts = (["country", "region", "producer", "variety", "process", "method"] as const).filter((key) => origin[key]);
  return (
    <>
      <h1 className="c-h1" style={{ paddingTop: 20 }}>{[origin.name_a, origin.name_b].filter(Boolean).join(" ")}</h1>
      {origin.body ? <p style={{ paddingTop: 10 }}>{origin.body}</p> : null}
      <dl className="c-facts" style={{ marginTop: 20 }}>
        {facts.map((key) => (
          <div key={key}><dt className="c-soft">{t(key)}</dt><dd>{origin[key]}</dd></div>
        ))}
      </dl>
      {origin.barista_note ? (
        <section className="c-section">
          <h2 className="c-h3">{t("barista_note")}</h2>
          <p>{origin.barista_note}</p>
          {origin.barista_attrib ? <p className="c-soft c-small" style={{ paddingTop: 6 }}>{origin.barista_attrib}</p> : null}
        </section>
      ) : null}
    </>
  );
}
