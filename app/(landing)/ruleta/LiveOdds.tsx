"use client";

import {
  RULETA_PACKS_PER_TIER,
  RULETA_SPIN_LIMIT,
  RULETA_WINDOW_LABEL,
  formatChance,
  type RuletaStatus,
  type StatusState
} from "../../../src/lib/tgc-ruleta";
import { PackIcon } from "./Wheel";

// Live prize stock and next-spin chances, shown before verification and on
// the ready screen. Structure: Rainbow's outcome rows with a right-aligned
// mono percentage, Cleo's "N of them are up for grabs" per prize, TikTok
// Shop's thin bar with the value on the right for the 150-spin cap. Numbers
// come only from Go via /api/ruleta/status; nothing here estimates odds.

const clock = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false
});

const STATIC_LINE = `${RULETA_SPIN_LIMIT} giros, ${RULETA_PACKS_PER_TIER} pulls legendarios y ${RULETA_PACKS_PER_TIER} raros en total.`;

export function LiveOdds({ state, after = false }: { state: StatusState; after?: boolean }) {
  return (
    <section className={`rl-live${after ? " rl-live--after" : ""}`} aria-labelledby="rl-live-title">
      <div className="rl-live__head">
        <h2 id="rl-live-title" className="rl-label">
          {state.status !== "live"
            ? "Premios · domingo 20"
            : state.data.soldOut
              ? "Premios agotados"
              : "Premios en vivo"}
        </h2>
        {state.status === "live" && (
          <p className="rl-live__time"><span className="rl-live__time-word">Actualizado </span>{clock.format(state.at)}</p>
        )}
      </div>
      {state.status === "loading" && <div className="rl-live__skeleton" aria-busy="true" />}
      {state.status === "live" && <Live data={state.data} after={after} />}
      {state.status === "closed" && (
        <p className="rl-live__msg">
          La ruleta abre el {RULETA_WINDOW_LABEL}. {STATIC_LINE}
        </p>
      )}
      {state.status === "unavailable" && (
        <p className="rl-live__msg">
          No pudimos cargar los números en vivo; lo intentamos de nuevo solos. {STATIC_LINE}
        </p>
      )}
    </section>
  );
}

function Live({ data, after }: { data: RuletaStatus; after: boolean }) {
  const tiers = [
    { tier: "legendary" as const, name: "Legendario", left: data.legendaryLeft, p: data.legendaryProbability },
    { tier: "rare" as const, name: "Raro", left: data.rareLeft, p: data.rareProbability }
  ];
  const used = data.spinLimit - data.spinsLeft;
  return (
    <>
      <ul className="rl-live__tiers">
        {tiers.map((t) => (
          <li key={t.tier}>
            <span className="rl-live__icon" aria-hidden="true">
              <PackIcon tier={t.tier} size={t.tier === "legendary" ? 22 : 18} />
            </span>
            <span className="rl-live__name">
              {t.name}
              <span className="rl-live__left">
                Quedan {t.left} de {RULETA_PACKS_PER_TIER}
              </span>
            </span>
            {data.soldOut || t.p === null ? null : (
              <span className="rl-live__pct">{formatChance(t.p)}</span>
            )}
          </li>
        ))}
      </ul>
      {data.soldOut || data.winProbability === null ? (
        <p className="rl-live__msg">
          {after
            ? "Ya se entregaron todos los premios."
            : "Ya se entregaron los premios. Si giraste hoy, todavía puedes ver tu resultado."}
        </p>
      ) : (
        <>
          <div className="rl-live__total">
            <span>Probabilidad de ganar un pull</span>
            <strong>{formatChance(data.winProbability)}</strong>
          </div>
          <div className="rl-live__spins">
            <div className="rl-live__row">
              <span>Giros disponibles</span>
              <span className="rl-live__num">
                {data.spinsLeft} de {data.spinLimit}
              </span>
            </div>
            <div
              className="rl-live__bar"
              role="progressbar"
              aria-label="Giros disponibles"
              aria-valuemin={0}
              aria-valuemax={data.spinLimit}
              aria-valuenow={data.spinsLeft}
              aria-valuetext={`${data.spinsLeft} de ${data.spinLimit}; ${used} usados`}
            >
              <span style={{ width: `${(data.spinsLeft / data.spinLimit) * 100}%` }} />
            </div>
          </div>
          <p className="rl-note">
            Son las probabilidades del próximo giro y cambian después de cada giro completado.
            {after ? "" : " Validar tu compra no reserva un premio ni un giro."}
          </p>
        </>
      )}
    </>
  );
}
