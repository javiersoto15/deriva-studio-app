"use client";

import { useEffect, useRef } from "react";

// Win moment: flat ochre rays turning slowly behind the wheel (the crate
// reveal pattern from Gotcha, printed instead of glowing) and one burst of
// paper confetti in the campaign colours. Confetti is a single canvas, ~90
// flat quads, done in under two seconds; it never runs for reduced motion
// or for a replayed result.

const COLORS = ["#E0A155", "#E8DFCB", "#F4EDE6", "#B87333"];

export function Rays({ tier }: { tier: "legendary" | "rare" }) {
  const n = tier === "legendary" ? 18 : 12;
  const rays = Array.from({ length: n }, (_v, i) => {
    const a = (i * 360) / n;
    const w = 360 / n / 2.6;
    const rad = (d: number) => ((d - 90) * Math.PI) / 180;
    const p = (d: number) => `${(200 + 260 * Math.cos(rad(d))).toFixed(1)},${(200 + 260 * Math.sin(rad(d))).toFixed(1)}`;
    return `M200,200 L${p(a - w)} L${p(a + w)} Z`;
  });
  return (
    <svg className={`rl-rays rl-rays--${tier}`} viewBox="0 0 400 400" aria-hidden="true">
      {rays.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function Confetti({ run }: { run: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const canvas = canvasRef.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { width, height } = canvas.getBoundingClientRect();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    g.scale(dpr, dpr);

    const parts = Array.from({ length: 90 }, () => {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const v = 380 + Math.random() * 420;
      return {
        x: width / 2,
        y: height * 0.46,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        w: 5 + Math.random() * 6,
        h: 8 + Math.random() * 8,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 14,
        flip: Math.random() * Math.PI * 2,
        vf: 6 + Math.random() * 10,
        c: COLORS[Math.floor(Math.random() * COLORS.length)]
      };
    });

    let raf = 0;
    let last = performance.now();
    const t0 = last;
    const frame = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const life = (now - t0) / 1000;
      g.clearRect(0, 0, width, height);
      g.globalAlpha = Math.max(0, Math.min(1, (2.1 - life) / 0.5));
      for (const p of parts) {
        p.vy += 900 * dt;
        p.vx *= 1 - 1.6 * dt;
        p.vy *= 1 - 1.1 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.flip += p.vf * dt;
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.scale(1, Math.cos(p.flip)); // paper turning over
        g.fillStyle = p.c;
        g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      }
      if (life < 2.1) raf = requestAnimationFrame(frame);
      else g.clearRect(0, 0, width, height);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return <canvas ref={canvasRef} className="rl-confetti" aria-hidden="true" />;
}
