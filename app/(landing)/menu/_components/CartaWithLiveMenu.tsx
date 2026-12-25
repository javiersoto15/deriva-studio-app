"use client";

import { useRouter } from "next/navigation";
import { Component, createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { currentMenu, type CachedPublicMenu, type LiveMenuResult } from "../../../../src/api/public-menu-freshness";
import { CartaA } from "./carta-a/CartaA";
import type { CartaView } from "./carta-a/doors";
import { CartaUnavailable } from "./CartaUnavailable";

const ENTRANCE: CartaView = { kind: "entrance" };
const ReceiveLiveMenu = createContext<(result: LiveMenuResult) => void>(() => {});

// The server answers within its 5 s timeout. Chromium reports nothing when a
// response is cut mid-way, so past this the stream counts as lost.
const LIVE_MENU_DEADLINE_MS = 8_000;

// router.refresh() on a dead connection leaves the page, so wait until it's back.
async function reconnected() {
  for (let wait = 1_000; ; wait = Math.min(wait * 2, 30_000)) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const ok = await fetch("/menu", { method: "HEAD", cache: "no-store" }).then((res) => res.ok, () => false);
    if (ok) return;
  }
}

// The saved carta. `children` is the streamed live read: its menu reaches the
// same mounted CartaA as new props, so the guest's door, scroll, focus and open
// sheet all survive the update.
export function CartaWithLiveMenu({ cached, children }: { cached: CachedPublicMenu; children: ReactNode }) {
  const [live, setLive] = useState<LiveMenuResult | null>(null);
  const router = useRouter();
  const menu = currentMenu(cached, live);

  // New children are a new read (the retry below). The key drops the old one,
  // which React would otherwise keep waiting for.
  const [read, setRead] = useState({ children, count: 0 });
  if (read.children !== children) setRead({ children, count: read.count + 1 });

  const retry = useCallback(async () => {
    setLive({ menu: null, at: Date.now() });
    await reconnected();
    router.refresh();
  }, [router]);

  useEffect(() => {
    if (live) return;
    const deadline = setTimeout(retry, LIVE_MENU_DEADLINE_MS);
    return () => clearTimeout(deadline);
  }, [live, retry]);

  return (
    <ReceiveLiveMenu value={setLive}>
      {menu ? <CartaA menu={menu} locale="es" initialView={ENTRANCE} unconfirmed={!live} /> : <CartaUnavailable />}
      <LostStream key={read.count} onLost={retry}>
        {children}
      </LostStream>
    </ReceiveLiveMenu>
  );
}

// Hands the live menu to the carta above. Until JavaScript can apply it (seconds
// on a slow phone, never without JavaScript), `staleCss` blanks what is outdated.
export function LiveMenu({ menu, at, staleCss }: LiveMenuResult & { staleCss: string }) {
  const receive = useContext(ReceiveLiveMenu);
  const [applied, setApplied] = useState(false);
  useEffect(() => {
    receive({ menu, at });
    setApplied(true);
  }, [receive, menu, at]);
  // A response cut mid-way can leave its style outside React's tree.
  useEffect(() => {
    if (applied && menu) document.querySelectorAll("style[data-stale-entrance]").forEach((style) => style.remove());
  }, [applied, menu]);
  return applied || !staleCss ? null : <style data-stale-entrance="">{staleCss}</style>;
}

// A connection dropped before the live menu arrives counts as a failed read,
// not as a broken page.
class LostStream extends Component<{ onLost: () => void; children: ReactNode }, { lost: boolean }> {
  state = { lost: false };
  static getDerivedStateFromError() {
    return { lost: true };
  }
  componentDidCatch() {
    this.props.onLost();
  }
  render() {
    return this.state.lost ? null : this.props.children;
  }
}
