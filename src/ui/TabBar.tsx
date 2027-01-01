"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useRef,
  useState,
  useTransition
} from "react";
import { useTranslations } from "next-intl";
import { FestiveStackedLogo } from "./FestiveStackedLogo";

export type TabKey = "hoy" | "carta" | "codigo" | "cartera" | "estudio";

export type TabBarProps = {
  active: TabKey;
};

const TABS: { key: TabKey; href: string; icon: string }[] = [
  { key: "hoy", href: "/hoy", icon: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3v2.5M12.5 3v2.5" },
  { key: "carta", href: "/carta", icon: "M4 6h16M4 12h16M4 18h10" },
  { key: "codigo", href: "/codigo", icon: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2M14 20h1M20 14v1" },
  { key: "cartera", href: "/cartera", icon: "M4 9h16v3.5H4zM5.5 12.5V20h13v-7.5M12 9v11M12 9C10 4 6.5 4.5 7 7c.3 1.4 2.5 2 5 2zM12 9c2-5 5.5-4.5 5-2-.3 1.4-2.5 2-5 2z" },
  { key: "estudio", href: "/estudio", icon: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20c.8-3.4 3.8-5 7.5-5s6.7 1.6 7.5 5" }
];

// Bottom bar on phones, top navigation from 900px. Full keyboard semantics:
// role=tablist + tab, aria-selected, roving tabindex, arrow / Home / End navigation.
//
// Tier 4 — Optimistic active state. Tapping a tab kicks off a React transition
// + router.push and immediately flips the displayed active tab to the
// destination, so the selected tab changes with the tap rather than waiting
// for the new RSC to stream. While the transition is in flight we expose
// `aria-busy` on the nav for assistive tech.
export function TabBar({ active }: TabBarProps) {
  const router = useRouter();
  const t = useTranslations("tabs");
  const refs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [isPending, startTransition] = useTransition();
  const [pendingTab, setPendingTab] = useState<TabKey | null>(null);

  // Clear the optimistic override once the URL has caught up (the parent
  // re-renders with `active` matching the destination).
  useEffect(() => {
    if (pendingTab && pendingTab === active) setPendingTab(null);
  }, [active, pendingTab]);

  const displayedActive: TabKey = pendingTab ?? active;

  function navigate(tab: TabKey, href: string) {
    if (tab === active) return;
    setPendingTab(tab);
    startTransition(() => router.push(href));
  }

  function focusTab(i: number) {
    const next = (i + TABS.length) % TABS.length;
    refs.current[next]?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    switch (event.key) {
      case "ArrowRight":
        event.preventDefault();
        focusTab(index + 1);
        break;
      case "ArrowLeft":
        event.preventDefault();
        focusTab(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusTab(0);
        break;
      case "End":
        event.preventDefault();
        focusTab(TABS.length - 1);
        break;
      case "Enter":
      case " ": {
        event.preventDefault();
        navigate(TABS[index].key, TABS[index].href);
        break;
      }
      default:
        break;
    }
  }

  function onClick(event: MouseEvent<HTMLAnchorElement>, tab: TabKey, href: string) {
    // Let modifier-clicks (cmd/ctrl/shift) and middle-clicks behave natively —
    // those open in new tab/window and shouldn't trigger our transition path.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    navigate(tab, href);
  }

  return (
    <div className="c-tabs">
      <div className="c-tabs__inner">
        <Link href="/hoy" className="c-tabs__logo" aria-label="Deriva" tabIndex={-1}>
          <FestiveStackedLogo height={56} />
        </Link>
        <nav role="tablist" aria-label={t("label")} aria-busy={isPending} className="c-tabs__list">
          {TABS.map((tab, index) => {
            const isActive = tab.key === displayedActive;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                ref={(el) => {
                  refs.current[index] = el;
                }}
                role="tab"
                aria-selected={isActive}
                aria-controls={`panel-${tab.key}`}
                id={`tab-${tab.key}`}
                tabIndex={isActive ? 0 : -1}
                onKeyDown={(e) => onKeyDown(e, index)}
                onClick={(e) => onClick(e, tab.key, tab.href)}
                className={`c-tabs__tab${tab.key === "codigo" ? " c-tabs__tab--code" : ""}`}
              >
                <span className="c-tabs__icon"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={tab.icon} />
                </svg></span>
                <span>{t(tab.key)}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
