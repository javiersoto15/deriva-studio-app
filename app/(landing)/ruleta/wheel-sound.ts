// Peg clicks and a short win chime, synthesised with Web Audio — no files to
// download. Created only from the spin tap (a user gesture). On iOS the
// session is marked "ambient" so the ringer switch still silences it.
// Android also gets a light haptic on the slower clicks.

export type WheelSound = {
  tick(intensity: number): void;
  chime(): void;
};

let ctx: AudioContext | null = null;
let clickBuffer: AudioBuffer | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "ambient";
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    if (!clickBuffer) {
      // 14 ms of decaying noise: a wooden flapper against a brass peg.
      const len = Math.floor(ctx.sampleRate * 0.014);
      clickBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = clickBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.0022));
      }
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Mute: stop anything already playing (clicks in flight, the chime tail). */
export function silenceWheelSound() {
  if (ctx && ctx.state === "running") void ctx.suspend();
}

/** Unmute: pick the suspended context back up (only after a tap made it). */
export function resumeWheelSound() {
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

export function createWheelSound(): WheelSound | null {
  const ac = audio();
  let lastClick = 0;
  let lastBuzz = 0;
  return {
    tick(intensity) {
      const now = performance.now();
      // At full speed the pegs pass faster than ears (or motors) resolve;
      // cap the rate so it reads as a rattle, not a buzz.
      if (now - lastBuzz > 70 && intensity < 0.5 && "vibrate" in navigator) {
        lastBuzz = now;
        try {
          navigator.vibrate(6);
        } catch {
          /* ignore */
        }
      }
      if (!ac || !clickBuffer || now - lastClick < 32) return;
      lastClick = now;
      const src = ac.createBufferSource();
      src.buffer = clickBuffer;
      src.playbackRate.value = 0.9 + Math.random() * 0.2;
      const band = ac.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 2400;
      band.Q.value = 1.4;
      const gain = ac.createGain();
      gain.gain.value = 0.18 + 0.22 * (1 - intensity);
      src.connect(band).connect(gain).connect(ac.destination);
      src.start();
    },
    chime() {
      if (!ac) return;
      const t = ac.currentTime;
      [659.25, 987.77].forEach((f, i) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.setValueAtTime(0, t + i * 0.09);
        g.gain.linearRampToValueAtTime(0.16, t + i * 0.09 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.09 + 0.6);
        o.connect(g).connect(ac.destination);
        o.start(t + i * 0.09);
        o.stop(t + i * 0.09 + 0.65);
      });
    }
  };
}
