"use client";

import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Act } from "./kit/act";
import { useReducedMotion } from "./kit/reduced-motion";
import { Stage } from "./kit/stage";
import "./walkthrough.css";

export type Play<S> = (act: Act<S>, step: (index: number) => void) => Promise<void>;

/**
 * One animated explanation. It plays once when most of it is visible, can be
 * stopped and replayed, and holds its result. The steps below say the same in
 * words, so the picture itself is hidden from assistive technology.
 */
export function Walkthrough<S extends object>({
  name,
  title,
  steps,
  start,
  result,
  play,
  children
}: {
  name: string;
  title: string;
  steps: readonly string[];
  start: S;
  /** The frame that tells the story alone: reduced motion, and after stopping. */
  result: S;
  /** Keep this outside the component: a new function restarts the script. */
  play: Play<S>;
  children: (state: S) => ReactNode;
}) {
  const t = useTranslations("howItWorks");
  const reduced = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"waiting" | "playing" | "finished" | "stopped">("waiting");
  const [run, setRun] = useState(0);
  const [current, setCurrent] = useState<number | null>(null);

  useEffect(() => {
    if (reduced || mode !== "waiting" || !box.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setMode("playing"),
      { threshold: 0.6 }
    );
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [mode, reduced]);

  const script = useMemo(
    () => async (act: Act<S>) => {
      setCurrent(0);
      await play(act, setCurrent);
      setCurrent(null);
      setMode("finished");
    },
    [play]
  );

  const settled = reduced || mode === "stopped";
  const animated = !reduced && (mode === "playing" || mode === "finished");
  const replay = () => {
    setRun((value) => value + 1);
    setMode("playing");
  };
  const stop = () => {
    setCurrent(null);
    setMode("stopped");
  };

  return (
    <section className="c-walk" aria-labelledby={`walk-${name}`}>
      <h2 id={`walk-${name}`} className="c-h2">{title}</h2>
      <div ref={box} className="c-walk__stage" data-walkthrough={name} aria-hidden="true" inert>
        <Stage<S>
          key={`${run}-${settled ? "result" : "play"}`}
          // Drawn larger than its column, so the demo never passes for a live control.
          width={436}
          height={550}
          initial={start}
          poster={settled ? result : start}
          script={animated ? script : undefined}
          cursor={{ at: { x: 304, y: 512 }, style: "touch" }}
          play="once"
        >
          {children}
        </Stage>
      </div>
      <ol className="c-walk__steps">
        {steps.map((step, index) => (
          <li key={step} data-current={current === index || undefined}>
            <span className="c-num" aria-hidden="true">{index + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {!reduced && mode !== "waiting" && (
        <button type="button" className="c-link" onClick={mode === "playing" ? stop : replay}>
          {mode === "playing" ? t("stop") : t("replay")}
          <span className="sr-only">: {title}</span>
        </button>
      )}
    </section>
  );
}

/** One moment on the stage. A later scene covers the one before it. */
export function Scene({ enter, tone, children }: { enter?: "open"; tone?: "confirmed"; children: ReactNode }) {
  return <div className="c-walk__scene" data-enter={enter} data-tone={tone}>{children}</div>;
}
