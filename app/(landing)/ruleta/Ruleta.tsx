"use client";

import { QRCodeSVG } from "qrcode.react";
import { useActionState, useCallback, useEffect, useRef, useState } from "react";
import { formatRewardDate } from "../../../src/lib/reward-display";
import {
  PRIZES,
  RESEND_COOLDOWN_S,
  RULETA_PICKUP_DEADLINE,
  RULETA_RESULT_KEY,
  RULETA_TERMS,
  RULETA_TOKEN_KEY,
  RULETA_WINDOW_LABEL,
  isExpired,
  landingRotation,
  readCachedResult,
  segmentAtRotation,
  spinDuration,
  spinPlan,
  serializeResult,
  tokenFromHash,
  type RequestState,
  type RuletaOutcome,
  type SpinResult,
  type SpinState,
  type StatusState
} from "../../../src/lib/tgc-ruleta";
import { requestRuletaLink, spinRuleta } from "../../../src/server/tgc-ruleta";
import { Confetti, Rays } from "./Celebration";
import { LiveOdds } from "./LiveOdds";
import { useRuletaStatus } from "./use-status";
import { PackIcon, Wheel, type WheelHandle } from "./Wheel";
import { createWheelSound, resumeWheelSound, silenceWheelSound } from "./wheel-sound";

type Phase =
  | { kind: "boot" }
  | { kind: "request"; notice?: "badlink" }
  | { kind: "ready"; error?: SpinState }
  | { kind: "spinning"; result: SpinResult }
  | { kind: "result"; result: SpinResult }
  | { kind: "soldout" }
  | { kind: "closed" };

const SOUND_KEY = "deriva.tgc.ruleta.sound";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function session() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

// Seconds left on a countdown that restarts whenever `seconds`/`key` change.
function useCountdown(seconds: number, key: unknown): number {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (seconds <= 0) {
      setLeft(0);
      return;
    }
    const until = Date.now() + seconds * 1000;
    setLeft(seconds);
    const id = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [seconds, key]);
  return left;
}

export function Ruleta() {
  const [phase, setPhase] = useState<Phase>({ kind: "boot" });
  const [busy, setBusy] = useState(false);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [fresh, setFresh] = useState(false); // a win revealed by this spin, not a replay
  const [sound, setSound] = useState(true);
  const tokenRef = useRef<string | null>(null);
  const settleTimer = useRef<number | null>(null);
  const wheelRef = useRef<WheelHandle>(null);
  const soundRef = useRef(true);
  soundRef.current = sound;
  const spinIdRef = useRef(0); // completion runs once per spin
  const { state: live, refresh: refreshLive } = useRuletaStatus();
  // While the wheel turns, keep showing the numbers from before the spin: a
  // refresh mid-animation would drop a tier's count and give the result away.
  const [frozenLive, setFrozenLive] = useState<StatusState | null>(null);
  const liveShown = frozenLive ?? live;
  // No prize can be won any more. Recovery stays open: requesting a link and
  // spinning still return today's result, but nothing invites new play.
  const soldOutLive = liveShown.status === "live" && liveShown.data.soldOut;

  // Boot: the inline script already moved #token= into sessionStorage. This
  // repeats it in case that script didn't run, then decides the first view.
  useEffect(() => {
    const store = session();
    const fromHash = tokenFromHash(window.location.hash);
    if (window.location.hash) {
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
    }
    if (fromHash) {
      store?.setItem(RULETA_TOKEN_KEY, fromHash);
      store?.removeItem(RULETA_RESULT_KEY);
    }
    const token = fromHash ?? store?.getItem(RULETA_TOKEN_KEY) ?? null;
    tokenRef.current = token;

    try {
      if (window.localStorage.getItem(SOUND_KEY) === "off") setSound(false);
    } catch {
      /* storage blocked: keep the default */
    }

    const cached = readCachedResult(store?.getItem(RULETA_RESULT_KEY) ?? null);
    if (cached) {
      const at = landingRotation(cached.outcome, 0, Math.random(), 0);
      wheelRef.current?.setAngle(at);
      setHighlight(segmentAtRotation(at));
      setPhase({ kind: "result", result: cached });
    } else {
      store?.removeItem(RULETA_RESULT_KEY);
      setPhase(token ? { kind: "ready" } : { kind: "request" });
    }
  }, []);

  const forgetToken = useCallback(() => {
    session()?.removeItem(RULETA_TOKEN_KEY);
    tokenRef.current = null;
  }, []);

  const reveal = useCallback((result: SpinResult, at: number, celebrate: boolean, spinId?: number) => {
    // The animation promise and the hidden-tab fallback both call this; the
    // first one for a given spin wins, the second is ignored.
    if (spinId !== undefined) {
      if (spinId !== spinIdRef.current) return;
      spinIdRef.current += 1;
    }
    if (settleTimer.current) window.clearTimeout(settleTimer.current);
    settleTimer.current = null;
    setHighlight(segmentAtRotation(at));
    setPhase((p) => (p.kind === "result" ? p : { kind: "result", result }));
    setFrozenLive(null);
    if (celebrate && result.outcome !== "none") {
      setFresh(true);
      if (soundRef.current) createWheelSound()?.chime();
    }
    refreshLive();
  }, [refreshLive]);

  const toggleSound = () => {
    setSound((on) => {
      try {
        window.localStorage.setItem(SOUND_KEY, on ? "off" : "on");
      } catch {
        /* ignore */
      }
      if (on) silenceWheelSound();
      else resumeWheelSound();
      return !on;
    });
  };

  async function spin() {
    const token = tokenRef.current;
    if (!token || busy) return;
    setBusy(true);
    let state: SpinState;
    try {
      state = await spinRuleta(token);
    } catch {
      state = { status: "error" };
    }
    setBusy(false);
    if (state.status !== "result") refreshLive();

    switch (state.status) {
      case "result": {
        const result = state.result;
        session()?.setItem(RULETA_RESULT_KEY, serializeResult(result));
        const wheel = wheelRef.current;
        const reduced = prefersReducedMotion();
        const from = wheel?.angle() ?? 0;
        if (result.replay || reduced || !wheel) {
          // A replay (already decided today) or reduced motion: show the
          // settled result directly, no spin and no confetti.
          const at = landingRotation(result.outcome, from, Math.random(), 0);
          wheel?.setAngle(at);
          reveal(result, at, false);
          return;
        }
        const to = landingRotation(result.outcome, from, Math.random(), 6);
        const id = spinIdRef.current;
        setHighlight(null);
        setFrozenLive(live);
        setPhase({ kind: "spinning", result });
        // Fallback in case animation frames stall (tab hidden mid-spin).
        settleTimer.current = window.setTimeout(
          () => reveal(result, to, true, id),
          spinDuration(spinPlan(from, to)) + 800
        );
        void wheel.spin(to).then(() => reveal(result, to, true, id));
        return;
      }
      case "badlink":
        forgetToken();
        setPhase({ kind: "request", notice: "badlink" });
        return;
      case "soldout":
        setPhase({ kind: "soldout" });
        return;
      case "closed":
        setPhase({ kind: "closed" });
        return;
      default:
        setPhase({ kind: "ready", error: state });
    }
  }

  const spinning = phase.kind === "spinning";
  const won = phase.kind === "result" && phase.result.outcome !== "none" ? phase.result.outcome : null;
  const canSpin = phase.kind === "ready" && !busy && !(phase.error && "retryAfter" in phase.error);
  const hub =
    phase.kind === "ready" ? (
      <button
        type="button"
        className="rl-hub rl-hub--go"
        onClick={spin}
        disabled={!canSpin}
        aria-label={soldOutLive ? "Ver mi resultado" : "Girar la ruleta"}
      >
        {busy ? "…" : soldOutLive ? "Ver" : "Girar"}
      </button>
    ) : (
      <span className="rl-hub" aria-hidden="true">
        §
      </span>
    );

  return (
    <div className="rl-layout">
      <section className="rl-hero" aria-labelledby="rl-title">
        <p className="rl-kicker">§ Trading Fest · Ruleta</p>
        <h1 id="rl-title" className="rl-title">
          Gira por
          <span className="rl-title__accent"> un pull.</span>
        </h1>
        {(phase.kind === "request" || phase.kind === "boot") && (
          <p className="rl-deck">
            {soldOutLive
              ? "Ya se entregaron los 10 premios. Si giraste hoy, aquí puedes recuperar tu resultado."
              : "Compra en Deriva, ingresa tu correo y el código de tu comprobante, y te enviamos un enlace para girar."}
          </p>
        )}
      </section>

      <div className="rl-stage">
        {won && <Rays tier={won} />}
        <Wheel
          ref={wheelRef}
          idle={phase.kind === "boot" || phase.kind === "request" || phase.kind === "ready"}
          dim={phase.kind === "soldout" || phase.kind === "closed"}
          highlight={phase.kind === "result" ? highlight : null}
          celebrate={Boolean(won)}
          hub={hub}
          muted={!sound}
        />
        <Confetti run={fresh && Boolean(won)} />
        <button
          type="button"
          className="rl-sound"
          onClick={toggleSound}
          aria-pressed={sound}
          aria-label={sound ? "Silenciar la ruleta" : "Activar sonido de la ruleta"}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" fill="currentColor" />
            {sound ? (
              <path d="M16 9 C17.5 10.5 17.5 13.5 16 15 M18.5 6.5 C21.5 9.5 21.5 14.5 18.5 17.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            ) : (
              <path d="M16 9 L21 15 M21 9 L16 15" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            )}
          </svg>
        </button>
        <p className="rl-sr" role="status" aria-live="polite">
          {spinning ? "Girando la ruleta…" : ""}
        </p>
      </div>

      <div className="rl-panel">
        {phase.kind === "boot" && <div className="rl-skeleton" aria-busy="true" />}
        {(phase.kind === "request" || phase.kind === "ready" || phase.kind === "spinning") && (
          <LiveOdds state={liveShown} />
        )}
        {phase.kind === "request" && <RequestForm notice={phase.notice} recoverOnly={soldOutLive} />}
        {(phase.kind === "ready" || phase.kind === "spinning") && (
          <SpinCard
            recoverOnly={soldOutLive}
            error={phase.kind === "ready" ? phase.error : undefined}
            busy={busy}
            spinning={spinning}
            onSpin={spin}
          />
        )}
        {phase.kind === "result" && <ResultCard result={phase.result} fresh={fresh} />}
        {phase.kind === "soldout" && (
          <div className="rl-card" role="status">
            <p className="rl-label rl-label--ochre">Premios agotados</p>
            <h2 className="rl-card__title">Se acabaron los pulls.</h2>
            <p className="rl-card__body">
              Ya entregamos los 5 legendarios y los 5 raros. No quedan más
              premios.
            </p>
          </div>
        )}
        {phase.kind === "closed" && (
          <div className="rl-card" role="status">
            <p className="rl-label rl-label--ochre">Ruleta cerrada</p>
            <h2 className="rl-card__title">Ahora no se puede girar.</h2>
            <p className="rl-card__body">La ruleta funciona el {RULETA_WINDOW_LABEL}.</p>
          </div>
        )}
        {/* After a result: updated totals below the card, so the QR stays first. */}
        {(phase.kind === "result" || phase.kind === "soldout" || phase.kind === "closed") && (
          <LiveOdds state={liveShown} after />
        )}
      </div>

      <div className="rl-info">
      <Prizes />

      <section className="rl-terms" aria-labelledby="rl-terms-title">
        <h2 id="rl-terms-title" className="rl-label">
          Cómo funciona
        </h2>
        <ol className="rl-terms__list">
          {RULETA_TERMS.map((term, i) => (
            <li key={term}>
              <span className="rl-terms__n" aria-hidden="true">
                {String(i + 1).padStart(2, "0")}
              </span>
              {term}
            </li>
          ))}
        </ol>
      </section>
      </div>
    </div>
  );
}

function Prizes() {
  const rows: RuletaOutcome[] = ["legendary", "rare", "none"];
  return (
    <section className="rl-prizes" aria-labelledby="rl-prizes-title">
      <h2 id="rl-prizes-title" className="rl-label">
        Premios · domingo 20 de diciembre
      </h2>
      <ul className="rl-prizes__list">
        {rows.map((o) => (
          <li key={o}>
            <span className="rl-prizes__icon" aria-hidden="true">
              <PackIcon tier={o} size={o === "none" ? 28 : o === "legendary" ? 24 : 20} />
            </span>
            <span className="rl-prizes__name">{PRIZES[o].label}</span>
            <span className="rl-prizes__qty">
              {o === "none" ? "La mayoría" : `5 · ${PRIZES[o].detail.toLowerCase()}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="rl-note">
        La ruleta es ilustrativa: el resultado lo decide nuestro sistema al girar y las
        franjas no muestran probabilidades.
      </p>
    </section>
  );
}

function SpinCard({
  recoverOnly,
  error,
  busy,
  spinning,
  onSpin
}: {
  recoverOnly: boolean;
  error?: SpinState;
  busy: boolean;
  spinning: boolean;
  onSpin: () => void;
}) {
  const retry =
    error && (error.status === "throttled" || error.status === "unavailable") ? error.retryAfter : 0;
  const left = useCountdown(retry, error);
  const disabled = busy || spinning || left > 0;
  return (
    <div className="rl-card rl-card--plain">
      <p className="rl-label rl-label--ochre">Correo verificado</p>
      {recoverOnly ? (
        <>
          <h2 className="rl-card__title">Ya no quedan premios.</h2>
          <p className="rl-card__body">
            Si ya giraste hoy, toca el botón para ver tu resultado y tu QR.
          </p>
        </>
      ) : (
        <>
          <h2 className="rl-card__title">Tu giro de hoy está listo.</h2>
          <p className="rl-card__body">
            Al girar usas tu giro del día. El resultado se decide en el momento, con las
            probabilidades de ese giro, y la ruleta se detiene donde corresponde.
          </p>
        </>
      )}
      <button type="button" className="rl-btn" onClick={onSpin} disabled={disabled}>
        {spinning
          ? "Girando…"
          : busy
            ? "Preparando…"
            : left > 0
              ? `Prueba en ${left} s`
              : recoverOnly
                ? "Ver mi resultado"
                : "Girar la ruleta"}
      </button>
      {error && (
        <p className="rl-msg" role="alert">
          {error.status === "throttled"
            ? `Hiciste varios intentos seguidos. Prueba otra vez en ${left} s.`
            : error.status === "unavailable"
              ? `Estamos recibiendo muchos giros. Prueba otra vez en ${left} s.`
              : "No pudimos conectarnos. Revisa tu señal y vuelve a intentarlo."}
        </p>
      )}
    </div>
  );
}

function ResultCard({ result, fresh }: { result: SpinResult; fresh: boolean }) {
  if (result.outcome === "none") {
    return (
      <div className="rl-card rl-card--enter" role="status">
        <p className="rl-label">Resultado</p>
        <h2 className="rl-card__title">Esta vez no hubo pull.</h2>
        <p className="rl-card__body">
          Gracias por girar. {result.replay ? "Este es tu resultado de hoy." : ""} Pasa
          por el carro de Deriva por un café mientras recorres la feria.
        </p>
      </div>
    );
  }
  return <WinCard result={result} fresh={fresh} />;
}

// Hides the QR the moment pickup closes: one timer aimed at expires_at, plus
// a recheck whenever the tab comes back (timers stall in background tabs and
// bfcache restores), so a QR left on screen never reaches the cart late.
function useExpired(result: SpinResult): boolean {
  const [expired, setExpired] = useState(() => isExpired(result));
  useEffect(() => {
    const check = () => setExpired(isExpired(result));
    check();
    if (!result.expiresAt) return;
    const ms = Date.parse(result.expiresAt) - Date.now();
    // setTimeout caps near 24.8 days; a same-day expiry is far below that.
    const timer = ms > 0 ? window.setTimeout(check, Math.min(ms + 250, 2 ** 31 - 1)) : null;
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    return () => {
      if (timer) window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
    };
  }, [result]);
  return expired;
}

function WinCard({ result, fresh }: { result: SpinResult; fresh: boolean }) {
  const prize = PRIZES[result.outcome];
  const until = formatRewardDate(result.expiresAt);
  const expired = useExpired(result);
  useEffect(() => {
    if (expired) session()?.removeItem(RULETA_RESULT_KEY);
  }, [expired]);
  if (expired) {
    return (
      <div className="rl-card" role="status">
        <p className="rl-label rl-label--ochre">Premio vencido</p>
        <h2 className="rl-card__title">{prize.label}</h2>
        <p className="rl-card__body">
          Este premio se podía retirar hasta el {until}. Ya no se puede canjear.
        </p>
      </div>
    );
  }
  return (
    <div className={`rl-card rl-card--win rl-card--${result.outcome}${fresh ? " rl-card--enter" : ""}`} role="status">
      <div className="rl-win__head">
        <PackIcon tier={result.outcome} size={result.outcome === "legendary" ? 44 : 38} className="rl-win__pack" />
        <div>
          <p className="rl-label rl-label--ochre">{result.replay ? "Tu premio de hoy" : "Ganaste"}</p>
          <h2 className="rl-card__title">{prize.label}</h2>
        </div>
      </div>
      <p className="rl-card__body">{prize.detail}. Muestra este QR en el carro para retirarlo.</p>
      {result.qrPayloadUrl && (
        <div className="rl-qr">
          <QRCodeSVG
            value={result.qrPayloadUrl}
            size={208}
            level="M"
            marginSize={2}
            bgColor="#FFFFFF"
            fgColor="#000000"
            title={`QR de tu ${prize.label}`}
          />
        </div>
      )}
      {result.shortCode && (
        <>
          <p className="rl-label rl-label--center">Código</p>
          <p className="rl-code">{result.shortCode}</p>
        </>
      )}
      <dl className="rl-meta">
        <div>
          <dt>Dónde</dt>
          <dd>Carro de Deriva · Estación Mapocho</dd>
        </div>
        <div>
          <dt>Retira antes de</dt>
          <dd>{until || RULETA_PICKUP_DEADLINE}</dd>
        </div>
      </dl>
      <p className="rl-note">
        Si cierras esta página, pide otro enlace con el mismo correo: verás el mismo
        premio.
      </p>
    </div>
  );
}

const initialRequest: RequestState = { status: "idle" };

function RequestForm({ notice, recoverOnly }: { notice?: "badlink"; recoverOnly: boolean }) {
  const [state, action, pending] = useActionState(requestRuletaLink, initialRequest);
  // Controlled so a rejected attempt keeps what was typed (React resets
  // uncontrolled fields after a form action). The purchase code lives only
  // here, in memory: no storage, URL or analytics, gone when the form is.
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const retry =
    state.status === "throttled" || state.status === "unavailable"
      ? state.retryAfter
      : state.status === "accepted"
        ? RESEND_COOLDOWN_S
        : 0;
  const left = useCountdown(retry, state);

  if (state.status === "soldout") {
    return (
      <div className="rl-card" role="status">
        <p className="rl-label rl-label--ochre">Premios agotados</p>
        <h2 className="rl-card__title">Se acabaron los pulls.</h2>
        <p className="rl-card__body">
          Ya entregamos los 5 legendarios y los 5 raros. No quedan más premios.
        </p>
      </div>
    );
  }
  if (state.status === "closed") {
    return (
      <div className="rl-card" role="status">
        <p className="rl-label rl-label--ochre">Ruleta cerrada</p>
        <h2 className="rl-card__title">Ahora no se puede girar.</h2>
        <p className="rl-card__body">La ruleta funciona el {RULETA_WINDOW_LABEL}.</p>
      </div>
    );
  }
  if (state.status === "accepted") {
    return (
      <div className="rl-card" role="status" aria-live="polite">
        <p className="rl-label rl-label--ochre">Revisa tu correo</p>
        <h2 className="rl-card__title">Te enviamos el enlace.</h2>
        <p className="rl-card__body">
          Abre el correo que llegó a <strong>{state.email || "tu correo"}</strong> en este
          teléfono y toca «Abrir la ruleta». El enlace dura 15 minutos. Si no aparece,
          revisa spam o promociones.
        </p>
        <form action={action} className="rl-form rl-form--inline">
          <input type="hidden" name="email" value={state.email} />
          <input type="hidden" name="transaction_code" value={code} />
          <button type="submit" className="rl-btn rl-btn--ghost" disabled={pending || left > 0}>
            {pending ? "Enviando…" : left > 0 ? `Reenviar en ${left} s` : "Reenviar enlace"}
          </button>
        </form>
      </div>
    );
  }

  const emailBad = state.status === "invalid";
  const codeBad = state.status === "badcode" || state.status === "purchase";
  const message =
    state.status === "invalid"
      ? "Revisa el correo: parece que le falta algo."
      : state.status === "badcode"
        ? "Revisa el código: usa solo letras, números y guiones, tal como aparece en tu comprobante."
        : state.status === "throttled"
        ? `Ya pediste un enlace hace poco. Prueba otra vez en ${left} s.`
        : state.status === "unavailable"
          ? `No pudimos revisar tu compra en este momento. Prueba otra vez en ${left} s con el mismo código.`
          : state.status === "error"
            ? "No pudimos conectarnos. Revisa tu señal y vuelve a intentarlo."
            : null;

  return (
    <form action={action} className="rl-form" noValidate>
      {recoverOnly && (
        <div className="rl-banner">
          <p className="rl-banner__title">¿Ya giraste hoy?</p>
          <p>
            Pide tu enlace con el mismo correo y el código de tu compra para ver tu
            resultado. Ya no se pueden ganar premios nuevos.
          </p>
        </div>
      )}
      {notice === "badlink" && (
        <p className="rl-banner" role="alert">
          Ese enlace venció o ya no sirve. Pide uno nuevo: tu resultado de hoy no cambia.
        </p>
      )}
      {state.status === "purchase" && (
        <div className="rl-banner" role="alert" id="rl-code-msg">
          <p className="rl-banner__title">No pudimos validar esa compra.</p>
          <p>
            Revisa que el código sea el de tu comprobante SumUp, de una compra de hoy en
            Deriva entre 11:00 y 20:00, y que no se haya usado en otro giro. Si sigue sin
            funcionar, pregunta en el carro de Deriva.
          </p>
        </div>
      )}
      <label className="rl-label" htmlFor="rl-email">
        Tu correo
      </label>
      <input
        id="rl-email"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        required
        placeholder="nombre@correo.cl"
        className="rl-input"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        aria-invalid={emailBad || undefined}
        aria-describedby={emailBad ? "rl-email-msg" : undefined}
      />
      <label className="rl-label rl-label--field" htmlFor="rl-code">
        Código de tu compra
      </label>
      <input
        id="rl-code"
        name="transaction_code"
        type="text"
        inputMode="text"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        required
        maxLength={64}
        pattern="[A-Za-z0-9\-]{1,64}"
        className="rl-input rl-input--code"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        aria-invalid={codeBad || undefined}
        aria-describedby={
          state.status === "purchase" ? "rl-code-msg rl-code-hint" : state.status === "badcode" ? "rl-email-msg rl-code-hint" : "rl-code-hint"
        }
      />
      <p id="rl-code-hint" className="rl-hint">
        El código de recibo o el ID de transacción de tu comprobante SumUp. Vale una
        compra de hoy en Deriva, de 11:00 a 20:00, y cada compra sirve para un giro. No
        compartas tu código: es la prueba de tu compra.
      </p>
      <input className="rl-hp" type="text" name="company" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {message && (
        <p id="rl-email-msg" className="rl-msg" role="alert">
          {message}
        </p>
      )}
      <button type="submit" className="rl-btn" disabled={pending || left > 0}>
        {pending
          ? "Enviando…"
          : left > 0
            ? `Prueba en ${left} s`
            : recoverOnly
              ? "Recuperar mi resultado →"
              : "Enviarme el enlace →"}
      </button>
      <p className="rl-note">
        Usamos tu correo solo para el giro y tu premio. Sin newsletter.{" "}
        <a href="/privacidad">Privacidad</a>
      </p>
    </form>
  );
}
