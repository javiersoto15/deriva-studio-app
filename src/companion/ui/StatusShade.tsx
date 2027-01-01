"use client";

import { useEffect, useState } from "react";

/**
 * In the phone apps the page runs under the status bar, whose icons are white.
 * Every screen opens on a dark Room; once paper scrolls up, this keeps them on dark.
 * Without a status bar over the page it has no height.
 */
export function StatusShade() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return <div className="c-shade" data-on={scrolled || undefined} aria-hidden="true" />;
}
