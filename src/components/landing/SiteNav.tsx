"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { todayHoursLabel } from "../../lib/open-now";
import { BRAND_NAME, INSTAGRAM_URL } from "../../seo/local-business";

// "match-up" intentionally matches no rendered tab — standalone campaign
// pages (reached via QR / Instagram) keep the nav for orientation but
// highlight none.
type Tab = "inicio" | "carta" | "eventos" | "resenas" | "visita" | "match-up";

// Single source for the desktop tab row AND the mobile sheet, so the two
// can never drift (the sheet exists because ≤900px hides the tab row).
const TABS: { id: Tab; href: string; label: string; numeral: string }[] = [
  { id: "inicio", href: "/", label: "Inicio", numeral: "I" },
  { id: "carta", href: "/menu", label: "La carta", numeral: "II" },
  { id: "eventos", href: "/eventos", label: "Eventos", numeral: "III" },
  { id: "resenas", href: "/resenas", label: "Reseñas", numeral: "IV" },
  { id: "visita", href: "/#visita", label: "Visita", numeral: "V" }
];

const SHEET_ID = "landing-nav-sheet";

export function SiteNav({
  active = "inicio",
  variant = "translucent",
  // Defaults to the brand. Only the paid Google Ads landing destinations pass
  // SITE_NAME, so the umbrella name never leaks onto surfaces that don't need
  // it for Name Prominence.
  brand = BRAND_NAME
}: {
  active?: Tab;
  variant?: "translucent" | "solid";
  brand?: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const firstLinkRef = useRef<HTMLAnchorElement | null>(null);
  // Weekday hours by default for the prerender/SSR pass; the real day is
  // resolved client-side after mount so we never read `new Date()` during
  // static prerender (Next 16 dynamic-IO). Only Sat/Sun differ from default.
  const [hoursLabel, setHoursLabel] = useState("08:00–21:00");

  useEffect(() => {
    setHoursLabel(todayHoursLabel());
  }, []);

  useEffect(() => {
    if (variant === "solid") return;
    const onScroll = () => setScrolled(window.scrollY > 80);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [variant]);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) toggleRef.current?.focus();
  }, []);

  // While open: lock page scroll, focus the first link, Escape closes, and
  // widening past the mobile breakpoint closes (the tab row is back).
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    firstLinkRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    const mq = window.matchMedia("(min-width: 901px)");
    const onWide = (e: MediaQueryListEvent) => {
      if (e.matches) close(false);
    };
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onWide);
    return () => {
      root.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onWide);
    };
  }, [open, close]);

  const solid = variant === "solid" || scrolled || open;

  return (
    <>
      <nav
        className={`landing-nav ${solid ? "is-scrolled" : ""}`}
        aria-label="Navegación principal"
      >
        <Link href="/" className="landing-nav__brand" onClick={() => close(false)}>
          <span className="landing-nav__diamond" aria-hidden="true" />
          <span>{brand}</span>
        </Link>
        <div className="landing-nav__tabs">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={t.href}
              className={`landing-nav__tab ${active === t.id ? "is-active" : ""}`}
              aria-current={active === t.id ? "page" : undefined}
            >
              {t.label}
            </Link>
          ))}
        </div>
        <span className="landing-nav__cue">Magnere 1570 · {hoursLabel}</span>
        <button
          ref={toggleRef}
          type="button"
          className="landing-nav__toggle"
          aria-expanded={open}
          aria-controls={SHEET_ID}
          onClick={() => (open ? close(true) : setOpen(true))}
        >
          <span>{open ? "Cerrar" : "Menú"}</span>
          <span
            className={`landing-nav__toggle-mark ${open ? "is-open" : ""}`}
            aria-hidden="true"
          />
        </button>
      </nav>

      {/* Sibling of <nav>, not a child: the translucent nav's backdrop-filter
          would otherwise become the containing block for this fixed sheet. */}
      <div
        id={SHEET_ID}
        className={`landing-sheet ${open ? "is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menú"
        hidden={!open}
      >
        <ol className="landing-sheet__list">
          {TABS.map((t, i) => (
            <li key={t.id}>
              <Link
                ref={i === 0 ? firstLinkRef : undefined}
                href={t.href}
                className={`landing-sheet__link ${active === t.id ? "is-active" : ""}`}
                aria-current={active === t.id ? "page" : undefined}
                onClick={() => close(false)}
              >
                <span className="landing-sheet__num">§ {t.numeral}</span>
                <span className="landing-sheet__label">{t.label}</span>
              </Link>
            </li>
          ))}
        </ol>
        <div className="landing-sheet__foot">
          <span>Magnere 1570 · Local 105 · Providencia</span>
          <span>Hoy · {hoursLabel}</span>
          <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer">
            @deriva.coffee.studio →
          </a>
        </div>
      </div>
    </>
  );
}
