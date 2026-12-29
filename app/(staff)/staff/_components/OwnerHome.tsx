"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import type { StockLink } from "../../../../src/staff/attendance";
import { QUEUE_LIMIT } from "../../../../src/staff/review";
import { LocationReview, type ReviewControls } from "./LocationReview";
import { TeamRoster, type TeamControls } from "./TeamRoster";

export type OwnerView = "equipo" | "por-revisar" | "mi-jornada";

const subscribe = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};

export function ownerView(hash: string): OwnerView {
  if (hash === "#revision-ubicaciones") return "por-revisar";
  return hash === "#por-revisar" || hash === "#mi-jornada" ? (hash.slice(1) as OwnerView) : "equipo";
}

/** Phones show the place alone, beside a shared "Stock"; the link keeps its full name for screen readers. */
function StockName({ label }: { label: string }) {
  const place = label.replace(/^Stock( de)? /, "");
  return (
    <span>
      <span className="staff-nav__prefix">{label.slice(0, label.length - place.length).trim()}</span>{" "}
      <span className="staff-nav__place">{place}</span>
    </span>
  );
}

/** An owner's three views and every stock. Views stay mounted, so a half-written reason survives. */
export function OwnerHome({
  today,
  links,
  team,
  review,
  children
}: {
  today: string;
  links: readonly StockLink[];
  team: TeamControls;
  review: ReviewControls;
  children: ReactNode;
}) {
  const view = ownerView(
    useSyncExternalStore(
      subscribe,
      () => window.location.hash,
      () => ""
    )
  );
  const { onRefresh: refreshTeam } = team;
  const { onRefresh: refreshReview } = review;
  const titles = useRef<Partial<Record<OwnerView, HTMLHeadingElement | null>>>({});
  const refresh = useRef({ refreshTeam, refreshReview });
  useEffect(() => {
    refresh.current = { refreshTeam, refreshReview };
  });

  const previous = useRef(view);
  useEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    window.scrollTo(0, 0);
    titles.current[view]?.focus({ preventScroll: true });
    if (view === "equipo") refresh.current.refreshTeam();
    if (view === "por-revisar") refresh.current.refreshReview();
  }, [view]);

  const count = review.state.load === "ready" ? review.state.items.length : null;
  const tabs: Array<[OwnerView, string]> = [
    ["equipo", "Equipo"],
    ["por-revisar", count === null ? "Por revisar" : `Por revisar · ${count >= QUEUE_LIMIT ? `${QUEUE_LIMIT}+` : count}`],
    ["mi-jornada", "Mi jornada"]
  ];
  const heading = (name: OwnerView, title: string) => (
    <div className="staff-heading">
      <h1
        tabIndex={-1}
        ref={(element) => {
          titles.current[name] = element;
        }}
      >
        {title}
      </h1>
      <p className="stock-heading__meta">{today}</p>
    </div>
  );

  return (
    <>
      <div className="staff-nav">
        <div className="staff-nav__inner">
          <nav className="staff-nav__views" aria-label="Dirección">
            <ul>
              {tabs.map(([name, label]) => (
                <li key={name}>
                  <a href={`#${name}`} aria-current={view === name ? "page" : undefined}>
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <nav className="staff-nav__stocks" aria-label="Stock">
            <span className="staff-nav__label" aria-hidden="true">
              Stock
            </span>
            <ul>
              {links.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>
                    <StockName label={link.label} />
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
      <main className="staff-main">
        <div hidden={view !== "equipo"}>
          {heading("equipo", "Equipo")}
          <TeamRoster {...team} reviewHref="#por-revisar" />
        </div>
        <div hidden={view !== "por-revisar"} className="staff-narrow">
          {heading("por-revisar", "Por revisar")}
          <LocationReview {...review} />
        </div>
        <div hidden={view !== "mi-jornada"}>
          {heading("mi-jornada", "Mi jornada")}
          {children}
        </div>
      </main>
    </>
  );
}
