"use client";

import { SEGMENTS, SEGMENT_STARTS, type RuletaOutcome } from "../../../src/lib/tgc-ruleta";

// Original wheel: flat slices in the campaign palette, thin prize slices so
// the drawing never implies equal odds, a fixed pointer at 12 o'clock and
// the § in the hub. No bulbs, chips or casino trim.

export const SLICE_FILL: Record<RuletaOutcome, string> = {
  legendary: "#E0A155", // ochre
  rare: "#E8DFCB", // sand
  none: "#2A1D15"
};

const R = 140;
const C = 150;

function point(deg: number, r = R) {
  const rad = ((deg - 90) * Math.PI) / 180;
  // Rounded so server and client render identical attributes (hydration).
  const round = (n: number) => Math.round(n * 100) / 100;
  return [round(C + r * Math.cos(rad)), round(C + r * Math.sin(rad))] as const;
}

function slicePath(start: number, deg: number) {
  const [x1, y1] = point(start);
  const [x2, y2] = point(start + deg);
  const large = deg > 180 ? 1 : 0;
  return `M${C},${C} L${x1.toFixed(2)},${y1.toFixed(2)} A${R},${R} 0 ${large} 1 ${x2.toFixed(2)},${y2.toFixed(2)} Z`;
}

export function Wheel({
  rotation,
  durationMs,
  dim = false,
  onSettled
}: {
  rotation: number;
  durationMs: number;
  dim?: boolean;
  onSettled?: () => void;
}) {
  return (
    <div className={`rl-wheel${dim ? " rl-wheel--dim" : ""}`} aria-hidden="true">
      <svg className="rl-wheel__pointer" viewBox="0 0 24 20" width="28" height="24">
        <path d="M12 20 L0 0 H24 Z" fill="#F4EDE6" />
      </svg>
      <svg
        className="rl-wheel__disc"
        viewBox="0 0 300 300"
        style={{
          transform: `rotate(${rotation}deg)`,
          transitionDuration: `${durationMs}ms`
        }}
        onTransitionEnd={(e) => {
          if (e.propertyName === "transform") onSettled?.();
        }}
      >
        <circle cx={C} cy={C} r={R + 6} fill="#140D09" stroke="rgba(232,223,203,0.35)" strokeWidth="1.5" />
        {SEGMENTS.map((s, i) => (
          <path
            key={i}
            d={slicePath(SEGMENT_STARTS[i], s.deg)}
            fill={SLICE_FILL[s.outcome]}
            stroke="#140D09"
            strokeWidth="2"
          />
        ))}
        {SEGMENTS.map((s, i) => {
          if (s.outcome !== "none") return null;
          // Hairline ticks inside the big slices — texture, not odds.
          return [0.25, 0.5, 0.75].map((f) => {
            const [x1, y1] = point(SEGMENT_STARTS[i] + s.deg * f, R - 4);
            const [x2, y2] = point(SEGMENT_STARTS[i] + s.deg * f, R - 16);
            return (
              <line key={`${i}-${f}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(232,223,203,0.18)" strokeWidth="1.5" />
            );
          });
        })}
      </svg>
      {/* Static hub: the § stays upright while the disc turns. */}
      <span className="rl-wheel__hub">§</span>
    </div>
  );
}
