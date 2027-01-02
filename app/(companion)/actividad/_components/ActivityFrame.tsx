import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { BackGlyph } from "../../../../src/companion/ui/Glyphs";
import { Paper, Room } from "../../../../src/companion/ui/Planes";

/** Both views of Actividad: the same room, with the switch at the top of the paper. */
export function ActivityFrame({ view, photo, review, children }: {
  view: "movements" | "receipts";
  photo?: boolean;
  /** Offers the general review once there is something to review. */
  review?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("activity");
  return (
    <div className="c-ground">
      <main className="c-screen c-screen--tabs">
        <Room
          photo={photo ? "bar" : undefined}
          nav={
            <>
              <Link href="/cartera" className="c-back"><BackGlyph />{t("back")}</Link>
              {review && <Link href="/feedback" className="c-link">{t("share_review")}</Link>}
            </>
          }
        >
          <h1 className="c-h1">{t("title")}</h1>
        </Room>
        <Paper>
          <nav className="c-chips c-views" aria-label={t("views")}>
            <Link href="/actividad" replace scroll={false} className="c-chip" aria-current={view === "movements" ? "page" : undefined}>{t("movements")}</Link>
            <Link href="/actividad?ver=boletas" replace scroll={false} className="c-chip" aria-current={view === "receipts" ? "page" : undefined}>{t("receipts")}</Link>
          </nav>
          {children}
        </Paper>
      </main>
    </div>
  );
}

export function ActivityLoading({ label }: { label?: string }) {
  const t = useTranslations("activity");
  return (
    <div className="c-late c-stack" aria-busy="true">
      <p className="sr-only" role="status">{label ?? t("loading")}</p>
      {[0, 1, 2].map((row) => <span key={row} className="c-skel" style={{ height: 84, borderRadius: 20 }} />)}
    </div>
  );
}
