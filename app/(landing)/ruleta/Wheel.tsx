"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import {
  PEG_ANGLES,
  SEGMENTS,
  SEGMENT_STARTS,
  spinAngleAt,
  spinDuration,
  spinPlan,
  type RuletaOutcome
} from "../../../src/lib/tgc-ruleta";
import { createWheelSound, type WheelSound } from "./wheel-sound";

// The wheel as a physical object, Deriva × Trading Fest edition. Built in
// flat, screen-printed planes (no gradients): a static back plate (stand,
// rim edge, floor shadow), one rotating face (slices, artwork, pegs, prize
// medallions), a static light plate (flat sheen and shade crescents), the
// hub and a mechanical flapper that the pegs push aside.
//
// Each moving plane is its own element turned with a CSS transform, so the
// phone's compositor spins pre-rasterised layers instead of repainting SVG
// every frame. One rAF loop drives the face angle and the flapper spring.
//
// The prize slices stay thin — the drawing never implies even odds. Their
// pack medallions sit on the rim so the tiers read clearly anyway.

export const SLICE_FILL: Record<RuletaOutcome, string> = {
  legendary: "#E0A155", // ochre
  rare: "#E8DFCB", // sand
  none: "#2A1D15"
};
const NONE_ALT = "#33241A";
const GROUND = "#140D09";
const DEEP = "#0B0705";
const RIM = "#3A2A1E";
const SAND = "#E8DFCB";
const OCHRE = "#E0A155";
const INK = "#F4EDE6";

// World frame shared by every layer.
const VW = 400;
const VH = 440;
const CX = 200;
const CY = 212;
const R_FACE = 168;
const R_RIM = 192;
const R_PEG = 180;
const PIVOT_Y = 14;

const ORIGIN = `${(CX / VW) * 100}% ${(CY / VH) * 100}%`;

const round = (n: number) => Math.round(n * 100) / 100;
function pt(deg: number, r: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return [round(CX + r * Math.cos(rad)), round(CY + r * Math.sin(rad))] as const;
}
function slicePath(start: number, deg: number, r = R_FACE) {
  const [x1, y1] = pt(start, r);
  const [x2, y2] = pt(start + deg, r);
  return `M${CX},${CY} L${x1},${y1} A${r},${r} 0 ${deg > 180 ? 1 : 0} 1 ${x2},${y2} Z`;
}
function arcPath(start: number, end: number, r: number) {
  const [x1, y1] = pt(start, r);
  const [x2, y2] = pt(end, r);
  return `M${x1},${y1} A${r},${r} 0 ${end - start > 180 ? 1 : 0} 1 ${x2},${y2}`;
}

// — Pack icons (original sealed foil packs, crimped top and bottom) ———————

const PACK_BODY =
  "M3 4 L5 2 L7 4 L9 2 L11 4 L13 2 L15 4 L17 2 L19 4 L21 2 L21 30 L19 28 L17 30 L15 28 L13 30 L11 28 L9 30 L7 28 L5 30 L3 28 Z";

/** Pack glyph in a 24×32 box. Legendary: tall pack, four-point star and a
 *  foil band. Rare: same pack, diamond emblem, no band. */
export function PackGlyph({
  tier,
  fill,
  mark
}: {
  tier: "legendary" | "rare";
  fill: string;
  mark: string;
}) {
  return (
    <g>
      <path d={PACK_BODY} fill={fill} />
      <rect x="3" y="7.5" width="18" height="1.6" fill={mark} opacity="0.55" />
      <rect x="3" y="23" width="18" height="1.6" fill={mark} opacity="0.55" />
      {tier === "legendary" ? (
        <>
          <path d="M12 9.6 L13.7 14.3 L18.4 16 L13.7 17.7 L12 22.4 L10.3 17.7 L5.6 16 L10.3 14.3 Z" fill={mark} />
          <path d="M18.2 10 L18.8 11.4 L20.2 12 L18.8 12.6 L18.2 14 L17.6 12.6 L16.2 12 L17.6 11.4 Z" fill={mark} />
        </>
      ) : (
        <path d="M12 11 L16.4 16 L12 21 L7.6 16 Z" fill={mark} />
      )}
    </g>
  );
}

/** Standalone pack icon for cards and the prize list. */
export function PackIcon({
  tier,
  size = 40,
  className
}: {
  tier: RuletaOutcome;
  size?: number;
  className?: string;
}) {
  if (tier === "none") {
    return (
      <svg className={className} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="18" fill={SLICE_FILL.none} stroke="rgba(232,223,203,0.4)" strokeWidth="1.5" />
        <g transform="translate(8 8) scale(0.6)" stroke={SAND} strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <CupArt />
        </g>
      </svg>
    );
  }
  const fill = tier === "legendary" ? OCHRE : SAND;
  return (
    <svg className={className} width={size} height={size * (32 / 24)} viewBox="0 0 24 32" aria-hidden="true">
      <PackGlyph tier={tier} fill={fill} mark={GROUND} />
    </svg>
  );
}

// — "Sin premio" artwork: four small Deriva scenes, line-drawn ————————————
// Drawn around a 40×40 box (0..40), top pointing out toward the rim.

function CupArt() {
  return (
    <>
      <path d="M9 18 H29 V24 C29 30 25 33 19 33 C13 33 9 30 9 24 Z" />
      <path d="M29 20 C34 20 34 27 29 27" />
      <path d="M5 36 H33" />
      <path d="M15 13 C13 10 17 8 15 5" />
      <path d="M22 13 C20 10 24 8 22 5" />
    </>
  );
}
function BeanArt() {
  return (
    <g transform="rotate(-28 20 20)">
      <ellipse cx="20" cy="20" rx="10.5" ry="15" />
      <path d="M20 6 C14 14 26 26 20 34" />
    </g>
  );
}
function CartArt() {
  return (
    <>
      <path d="M6 12 H34 L32 17 H8 Z" />
      <path d="M8 17 C9.5 20 12.5 20 14 17 C15.5 20 18.5 20 20 17 C21.5 20 24.5 20 26 17 C27.5 20 30.5 20 32 17" />
      <path d="M9 21 V30 H31 V21" />
      <path d="M18 24 H22" />
      <circle cx="13" cy="33.5" r="2.6" />
      <circle cx="27" cy="33.5" r="2.6" />
    </>
  );
}
function StationArt() {
  return (
    <>
      <path d="M5 34 H35" />
      <path d="M8 34 V18 H32 V34" />
      <path d="M14 34 V26 C14 21 26 21 26 26 V34" />
      <path d="M8 18 L20 8 L32 18" />
      <circle cx="20" cy="14.5" r="2.6" />
    </>
  );
}
const NONE_ART = [CupArt, CartArt, BeanArt, StationArt];

// — Layers ——————————————————————————————————————————————————————————

function BackPlate() {
  return (
    <svg className="rl-wheel__layer" viewBox={`0 0 ${VW} ${VH}`} aria-hidden="true">
      {/* floor shadow */}
      <ellipse cx={CX} cy={430} rx={150} ry={9} fill="#000" opacity="0.45" />
      {/* stand */}
      <path d="M168 392 H232 L262 428 H138 Z" fill="#2A1D15" />
      <path d="M138 428 H262 V433 H138 Z" fill={DEEP} />
      <path d="M168 392 H232 L236 397 H164 Z" fill={RIM} />
      <text
        x={CX}
        y={420}
        textAnchor="middle"
        className="rl-wheel__plate"
        fill={SAND}
      >
        DERIVA × TGC
      </text>
      {/* rim thickness — the coin edge seen from slightly above */}
      <circle cx={CX} cy={CY + 8} r={R_RIM} fill={DEEP} />
    </svg>
  );
}

function Face({ highlight }: { highlight: number | null }) {
  let noneIndex = 0;
  return (
    <>
      {/* rim band */}
      <circle cx={CX} cy={CY} r={R_RIM} fill={RIM} />
      <circle cx={CX} cy={CY} r={R_RIM - 1} fill="none" stroke="rgba(232,223,203,0.28)" strokeWidth="1" />
      <circle cx={CX} cy={CY} r={R_FACE + 3} fill="none" stroke={OCHRE} strokeWidth="2" />

      {/* slices */}
      {SEGMENTS.map((s, i) => {
        const fill = s.outcome === "none" ? (i % 4 === 1 ? SLICE_FILL.none : NONE_ALT) : SLICE_FILL[s.outcome];
        return <path key={`s${i}`} d={slicePath(SEGMENT_STARTS[i], s.deg)} fill={fill} />;
      })}

      {/* "sin premio" artwork + curved label */}
      {SEGMENTS.map((s, i) => {
        if (s.outcome !== "none") return null;
        const Art = NONE_ART[noneIndex++ % NONE_ART.length];
        const start = SEGMENT_STARTS[i];
        const mid = start + s.deg / 2;
        const id = `rl-arc-${i}`;
        return (
          <g key={`n${i}`}>
            <path id={id} d={arcPath(start + 6, start + s.deg - 6, 140)} fill="none" />
            <text className="rl-wheel__label" fill={SAND} opacity="0.78">
              <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">
                SIN PREMIO
              </textPath>
            </text>
            <g transform={`rotate(${mid} ${CX} ${CY}) translate(${CX - 24} ${CY - 128}) scale(1.2)`}>
              <g stroke={SAND} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity="0.9">
                <Art />
              </g>
            </g>
            {/* two small dots flanking the scene, a printed-ornament rhythm */}
            {[-0.32, 0.32].map((f) => {
              const [x, y] = pt(mid + s.deg * f, 104);
              return <circle key={f} cx={x} cy={y} r="1.8" fill={OCHRE} opacity="0.7" />;
            })}
          </g>
        );
      })}

      {/* prize slices: radial tier name + spark */}
      {SEGMENTS.map((s, i) => {
        if (s.outcome === "none") return null;
        const mid = SEGMENT_STARTS[i] + s.deg / 2;
        return (
          <g key={`p${i}`} transform={`rotate(${mid - 90} ${CX} ${CY})`}>
            <text x={CX + 60} y={CY + 3.4} className="rl-wheel__tier" fill={GROUND}>
              {s.outcome === "legendary" ? "LEGENDARIO" : "RARO"}
            </text>
            <path
              transform={`translate(${CX + 146} ${CY})`}
              d="M0 -5 L1.4 -1.4 L5 0 L1.4 1.4 L0 5 L-1.4 1.4 L-5 0 L-1.4 -1.4 Z"
              fill={GROUND}
            />
          </g>
        );
      })}

      {/* slice dividers — inlaid strips */}
      {SEGMENT_STARTS.map((a) => {
        const [x1, y1] = pt(a, 54);
        const [x2, y2] = pt(a, R_FACE + 2);
        return <line key={`d${a}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke={GROUND} strokeWidth="2.5" />;
      })}

      {/* landed face */}
      {highlight !== null && (
        <path
          className="rl-wheel__hit"
          d={slicePath(SEGMENT_STARTS[highlight], SEGMENTS[highlight].deg, R_FACE - 2)}
          fill="none"
          stroke={SEGMENTS[highlight].outcome === "none" ? SAND : INK}
          strokeWidth="4"
          strokeLinejoin="round"
        />
      )}

      {/* pegs */}
      {PEG_ANGLES.map((a) => {
        const [x, y] = pt(a, R_PEG);
        return (
          <g key={`g${a}`}>
            <circle cx={x} cy={y + 1.4} r="4.6" fill={DEEP} />
            <circle cx={x} cy={y} r="4.2" fill={OCHRE} />
            <circle cx={x - 1.2} cy={y - 1.2} r="1.4" fill="#F6D7A8" />
          </g>
        );
      })}

      {/* prize medallions on the rim, pack upright, pointing out */}
      {SEGMENTS.map((s, i) => {
        if (s.outcome === "none") return null;
        const mid = SEGMENT_STARTS[i] + s.deg / 2;
        const legendary = s.outcome === "legendary";
        return (
          <g key={`m${i}`} transform={`rotate(${mid} ${CX} ${CY}) translate(${CX} ${CY - R_PEG})`}>
            {legendary && (
              <path
                d="M0 -19 L4 -12 L12 -14 L11 -6 L18 -2 L12 3 L15 11 L7 11 L3 18 L-3 12 L-10 15 L-11 7 L-18 3 L-12 -2 L-15 -10 L-7 -10 L-4 -18 Z"
                fill={OCHRE}
                stroke={DEEP}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            )}
            <circle r="13.5" cy="1.2" fill={DEEP} />
            <circle r="13" fill={legendary ? OCHRE : SAND} stroke={GROUND} strokeWidth="2" />
            <circle r="10" fill="none" stroke={GROUND} strokeWidth="0.8" opacity="0.45" />
            <g transform="translate(-6.6 -8.8) scale(0.55)">
              <PackGlyph tier={legendary ? "legendary" : "rare"} fill={GROUND} mark={legendary ? OCHRE : SAND} />
            </g>
          </g>
        );
      })}

      {/* hub surround */}
      <circle cx={CX} cy={CY} r="56" fill={GROUND} />
      <circle cx={CX} cy={CY} r="52" fill="none" stroke={OCHRE} strokeWidth="1.2" opacity="0.6" strokeDasharray="2 5" />
    </>
  );
}

function LightPlate() {
  return (
    <svg className="rl-wheel__layer" viewBox={`0 0 ${VW} ${VH}`} aria-hidden="true">
      <defs>
        <mask id="rl-sheen">
          <rect width={VW} height={VH} fill="#fff" />
          <circle cx={CX + 14} cy={CY + 16} r={R_RIM} fill="#000" />
        </mask>
        <mask id="rl-shade">
          <rect width={VW} height={VH} fill="#fff" />
          <circle cx={CX - 12} cy={CY - 14} r={R_RIM} fill="#000" />
        </mask>
      </defs>
      {/* flat light from the upper left, flat shade lower right */}
      <circle cx={CX} cy={CY} r={R_RIM} fill={SAND} opacity="0.1" mask="url(#rl-sheen)" />
      <circle cx={CX} cy={CY} r={R_RIM} fill="#000" opacity="0.26" mask="url(#rl-shade)" />
      <path d={arcPath(292, 334, R_RIM - 4)} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />
      <path d={arcPath(340, 346, R_RIM - 4)} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" opacity="0.5" />
      {/* pointer mount: a brass bracket bolted over the rim */}
      <path d={`M${CX - 22} 0 H${CX + 22} V22 C${CX + 22} 30 ${CX + 14} 34 ${CX} 34 C${CX - 14} 34 ${CX - 22} 30 ${CX - 22} 22 Z`} fill={DEEP} transform="translate(0 2)" />
      <path d={`M${CX - 22} 0 H${CX + 22} V22 C${CX + 22} 30 ${CX + 14} 34 ${CX} 34 C${CX - 14} 34 ${CX - 22} 30 ${CX - 22} 22 Z`} fill={OCHRE} />
      <path d={`M${CX - 22} 0 H${CX + 22} V6 H${CX - 22} Z`} fill="#F6D7A8" opacity="0.6" />
      <circle cx={CX - 13} cy={11} r="2.4" fill={DEEP} />
      <circle cx={CX + 13} cy={11} r="2.4" fill={DEEP} />
    </svg>
  );
}

function Flapper() {
  // Local box 52×70, pivot at (26,12), tip at (26,62).
  return (
    <svg viewBox="0 0 52 70" aria-hidden="true">
      <path d="M26 2 C33 2 38 7 38 13 C38 22 30 44 26 64 C22 44 14 22 14 13 C14 7 19 2 26 2 Z" fill={DEEP} transform="translate(1.5 2)" />
      <path d="M26 2 C33 2 38 7 38 13 C38 22 30 44 26 64 C22 44 14 22 14 13 C14 7 19 2 26 2 Z" fill={INK} stroke={GROUND} strokeWidth="2" strokeLinejoin="round" />
      <path d="M26 30 C27.5 38 27 46 26 56" stroke={GROUND} strokeWidth="1.4" fill="none" opacity="0.35" strokeLinecap="round" />
      <circle cx="26" cy="12" r="6" fill={GROUND} />
      <circle cx="26" cy="12" r="3.4" fill={OCHRE} />
      <circle cx="25" cy="11" r="1.1" fill="#F6D7A8" />
    </svg>
  );
}

// — Motion ——————————————————————————————————————————————————————————

export type WheelHandle = {
  /** Current face rotation (deg, clockwise). */
  angle(): number;
  /** Jump to a rotation without animating (replays, reloads). */
  setAngle(deg: number): void;
  /** Spin to `to`; resolves once the face has settled. Clicks follow the
   *  live `muted` prop, so muting mid-spin silences the rest of it. */
  spin(to: number): Promise<void>;
};

const IDLE_DEG_PER_S = 5;
const CONTACT_DEG = 3.2; // how far before the flapper a peg starts pushing
const MAX_DEFLECT = 26; // flapper rotation at full push (deg)
const SPRING_K = 900; // flapper return spring
const SPRING_C = 26; // flapper damping

type Props = {
  idle: boolean;
  dim?: boolean;
  highlight: number | null;
  celebrate?: boolean;
  hub: React.ReactNode;
  muted: boolean;
};

export const Wheel = forwardRef<WheelHandle, Props>(function Wheel(
  { idle, dim = false, highlight, celebrate = false, hub, muted },
  ref
) {
  const faceRef = useRef<HTMLDivElement>(null);
  const flapRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const state = useRef({
    angle: 0,
    flap: 0, // deg, positive = tip pushed right
    flapV: 0,
    riding: false,
    lastT: 0,
    spin: null as null | {
      plan: ReturnType<typeof spinPlan>;
      t0: number;
      end: number;
      done: () => void;
      sound: WheelSound | null;
    },
    idle,
    muted,
    visible: true,
    raf: 0
  });
  state.current.idle = idle;
  state.current.muted = muted;

  const paint = () => {
    const s = state.current;
    if (faceRef.current) faceRef.current.style.transform = `rotate(${s.angle}deg)`;
    if (flapRef.current) flapRef.current.style.transform = `rotate(${-s.flap}deg)`;
  };

  // Signed distance (deg) from the flapper (top) to the nearest peg, in the
  // direction the face is turning: negative = peg still approaching.
  const pegContact = (angle: number, dir: number) => {
    let best = 0;
    for (const p of PEG_ANGLES) {
      let a = (((p + angle) % 360) + 540) % 360 - 180; // world angle, -180..180
      a *= dir;
      if (a > -CONTACT_DEG && a <= 0) best = Math.max(best, (a + CONTACT_DEG) / CONTACT_DEG);
    }
    return best * MAX_DEFLECT * dir;
  };

  // Pegs that passed the flapper (world angle 0) between two face angles.
  const pegCrossings = (from: number, to: number) => {
    let n = 0;
    for (const p of PEG_ANGLES) n += Math.abs(Math.floor((p + to) / 360) - Math.floor((p + from) / 360));
    return n;
  };

  const tick = (now: number) => {
    const s = state.current;
    const dt = Math.min(0.05, s.lastT ? (now - s.lastT) / 1000 : 0.016);
    s.lastT = now;
    const prev = s.angle;

    if (s.spin) {
      const t = now - s.spin.t0;
      s.angle = spinAngleAt(s.spin.plan, t);
      if (t >= s.spin.end) {
        s.angle = s.spin.plan.to;
        const done = s.spin.done;
        s.spin = null;
        done();
      }
    } else if (s.idle && s.visible) {
      s.angle += IDLE_DEG_PER_S * dt;
    }

    // Flapper: the peg pushes it (one-sided contact); when the peg slips
    // past, a damped spring flicks it back — that flick is the "tick".
    const moved = s.angle - prev;
    const dir = moved >= 0 ? 1 : -1;
    const push = pegContact(s.angle, dir);
    const riding =
      push !== 0 &&
      Math.abs(push) >= Math.abs(s.flap) - 0.01 &&
      (s.flap === 0 || Math.sign(push) === Math.sign(s.flap));
    if (riding) {
      s.flapV = (push - s.flap) / Math.max(dt, 0.001);
      s.flap = push;
    } else {
      // At speed a peg can cross between two frames without ever being
      // "in contact"; count crossings so the flapper still kicks and clicks.
      const crossed = s.spin ? pegCrossings(prev, s.angle) : 0;
      if (crossed > 0 && !s.riding) {
        s.flap = MAX_DEFLECT * 0.85 * dir;
        s.flapV = 0;
      }
      if ((s.riding || crossed > 0) && s.spin && !s.muted) s.spin.sound?.tick(Math.min(1, Math.abs(moved) / 6));
      const a = -SPRING_K * s.flap - SPRING_C * s.flapV;
      s.flapV += a * dt;
      s.flap += s.flapV * dt;
    }
    s.riding = riding;
    s.flap = Math.max(-MAX_DEFLECT * 1.2, Math.min(MAX_DEFLECT * 1.2, s.flap));

    paint();
    const settled = !s.spin && Math.abs(s.flap) < 0.05 && Math.abs(s.flapV) < 0.5;
    if (settled && !(s.idle && s.visible)) {
      s.flap = 0;
      s.flapV = 0;
      paint();
      s.raf = 0;
      s.lastT = 0;
      return;
    }
    s.raf = requestAnimationFrame(tick);
  };

  const ensureLoop = () => {
    const s = state.current;
    if (!s.raf) {
      s.lastT = 0;
      s.raf = requestAnimationFrame(tick);
    }
  };

  useImperativeHandle(ref, () => ({
    angle: () => state.current.angle,
    setAngle: (deg: number) => {
      state.current.angle = deg;
      paint();
    },
    spin: (to) =>
      new Promise<void>((resolve) => {
        const s = state.current;
        const plan = spinPlan(s.angle, to);
        s.spin = {
          plan,
          t0: performance.now(),
          end: spinDuration(plan),
          done: resolve,
          // Created from the tap, even if muted now, so unmuting mid-spin works.
          sound: createWheelSound()
        };
        ensureLoop();
      })
  }));

  // Idle drift only while the wheel is on screen and the tab is visible,
  // and never for reduced motion.
  useEffect(() => {
    const s = state.current;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      s.visible = document.visibilityState === "visible" && !reduce.matches && onScreen;
      if (s.idle && s.visible) ensureLoop();
    };
    let onScreen = true;
    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      update();
    });
    if (rootRef.current) io.observe(rootRef.current);
    document.addEventListener("visibilitychange", update);
    reduce.addEventListener("change", update);
    update();
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
      reduce.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    if (idle) ensureLoop();
  }, [idle]);

  useEffect(() => {
    const s = state.current;
    return () => {
      if (s.raf) cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className={`rl-wheel${dim ? " rl-wheel--dim" : ""}${celebrate ? " rl-wheel--win" : ""}`}
    >
      <BackPlate />
      <div ref={faceRef} className="rl-wheel__face" style={{ transformOrigin: ORIGIN }} aria-hidden="true">
        <svg className="rl-wheel__layer" viewBox={`0 0 ${VW} ${VH}`}>
          <Face highlight={highlight} />
        </svg>
      </div>
      <LightPlate />
      <div
        ref={flapRef}
        className="rl-wheel__flap"
        style={{
          left: `${((CX - 26) / VW) * 100}%`,
          top: `${((PIVOT_Y - 12) / VH) * 100}%`,
          width: `${(52 / VW) * 100}%`,
          height: `${(70 / VH) * 100}%`,
          transformOrigin: `50% ${(12 / 70) * 100}%`
        }}
        aria-hidden="true"
      >
        <Flapper />
      </div>
      <div className="rl-wheel__hub" style={{ top: `${(CY / VH) * 100}%` }}>
        {hub}
      </div>
    </div>
  );
});
