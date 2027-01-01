"use client";

import { useEffect, useRef, useState } from "react";

const DURATION_MS = 900;

/** A points figure that counts from its last value to the new one. */
export function Count({ value, from }: { value: number; from?: number }) {
  const [shown, setShown] = useState(from ?? value);
  const shownRef = useRef(shown);
  useEffect(() => {
    const start = shownRef.current;
    const show = (next: number) => {
      shownRef.current = next;
      setShown(next);
    };
    if (start === value) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(value);
      return;
    }
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - began) / DURATION_MS);
      show(Math.round(start + (value - start) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  // Read the result once, not every frame.
  return (
    <>
      {/* The final value holds the width, so the unit beside it stays put. */}
      <span aria-hidden="true" className="c-count">
        <span>{value.toLocaleString("es-CL")}</span>
        <span>{shown.toLocaleString("es-CL")}</span>
      </span>
      <span className="sr-only">{value.toLocaleString("es-CL")}</span>
    </>
  );
}
