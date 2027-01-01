"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";

import type { OriginCardView } from "../../api/hooks";
import { BackGlyph } from "../ui/Glyphs";
import { LoadProblem } from "../ui/LoadProblem";
import { Paper, Room } from "../ui/Planes";
import type { ScreenProblem } from "./ItemScreen";

/** One origin. `origin` undefined means loading, unless `problem` says it failed. */
export function OriginScreen({ origin, problem }: { origin: OriginCardView | undefined; problem?: ScreenProblem }) {
  const t = useTranslations("menu");
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Room nav={<Link href="/carta" className="c-back"><BackGlyph />{t("back")}</Link>} className="c-room--plain">
          {origin ? (
            <h1 className="c-h1">{[origin.name_a, origin.name_b].filter(Boolean).join(" ")}</h1>
          ) : problem ? null : (
            <span className="c-skel c-late" style={{ width: "70%", height: 38 }} />
          )}
        </Room>
        <Paper>
          {origin ? (
            <OriginBody origin={origin} />
          ) : problem ? (
            <LoadProblem {...problem} />
          ) : (
            <div className="c-late" aria-busy="true">
              <p className="sr-only" role="status">{t("item_loading")}</p>
              <span className="c-skel" style={{ height: 220, borderRadius: 20 }} />
            </div>
          )}
        </Paper>
      </main>
    </div>
  );
}

function OriginBody({ origin }: { origin: OriginCardView }) {
  const t = useTranslations("origin");
  const facts = (["country", "region", "producer", "variety", "process", "method"] as const).filter((key) => origin[key]);
  return (
    <>
      {origin.body ? <p>{origin.body}</p> : null}
      <dl className="c-facts" style={{ marginTop: 20 }}>
        {facts.map((key) => (
          <div key={key}><dt className="c-soft">{t(key)}</dt><dd>{origin[key]}</dd></div>
        ))}
      </dl>
      {origin.barista_note ? (
        <section className="c-section" style={{ paddingTop: 24 }}>
          <h2 className="c-kicker">{t("barista_note")}</h2>
          <div className="c-well">
            <p>{origin.barista_note}</p>
            {origin.barista_attrib ? <p className="c-soft c-small" style={{ paddingTop: 4 }}>{origin.barista_attrib}</p> : null}
          </div>
        </section>
      ) : null}
    </>
  );
}
