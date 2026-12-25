"use client";

import { Component, createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { currentMenu, type CachedPublicMenu, type LiveMenuResult } from "../../../../src/api/public-menu-freshness";
import { CartaA } from "./carta-a/CartaA";
import type { CartaView } from "./carta-a/doors";
import { CartaUnavailable } from "./CartaUnavailable";

const ENTRANCE: CartaView = { kind: "entrance" };
const ReceiveLiveMenu = createContext<(result: LiveMenuResult) => void>(() => {});

// The saved carta. `children` is the streamed live read: its menu reaches the
// same mounted CartaA as new props, so the guest's door, scroll, focus and open
// sheet all survive the update.
export function CartaWithLiveMenu({ cached, children }: { cached: CachedPublicMenu; children: ReactNode }) {
  const [live, setLive] = useState<LiveMenuResult | null>(null);
  const menu = currentMenu(cached, live);
  return (
    <ReceiveLiveMenu value={setLive}>
      {menu ? <CartaA menu={menu} locale="es" initialView={ENTRANCE} /> : <CartaUnavailable />}
      <LostStream onLost={setLive}>{children}</LostStream>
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
  return applied || !staleCss ? null : <style>{staleCss}</style>;
}

// A connection dropped before the live menu arrives counts as a failed read,
// not as a broken page.
class LostStream extends Component<{ onLost: (result: LiveMenuResult) => void; children: ReactNode }, { lost: boolean }> {
  state = { lost: false };
  static getDerivedStateFromError() {
    return { lost: true };
  }
  componentDidCatch() {
    this.props.onLost({ menu: null, at: Date.now() });
  }
  render() {
    return this.state.lost ? null : this.props.children;
  }
}
