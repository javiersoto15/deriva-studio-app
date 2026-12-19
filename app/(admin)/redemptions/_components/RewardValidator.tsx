"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  lookupRewardAction,
  redeemRewardAction,
  type RewardCardState
} from "../../../../src/server/campaign-rewards";
import {
  formatRewardDate as tz,
  personalStart,
  redeemWhere
} from "../../../../src/lib/reward-display";

const STATUS_LABEL: Record<string, string> = {
  issued: "Vigente",
  redeemed: "Canjeado",
  expired: "Expirado"
};

export function RewardValidator({
  initialCode = "",
  initialState
}: {
  initialCode?: string;
  initialState: RewardCardState;
}) {
  // "Validar otro código" remounts the validator with a clean state, so a
  // finished card (redeemed, expired, error) never blocks the next lookup.
  const [round, setRound] = useState(0);
  const fresh = round > 0;
  return (
    <Validator
      key={round}
      initialCode={fresh ? "" : initialCode}
      initialState={fresh ? { status: "idle" } : initialState}
      onReset={() => setRound((r) => r + 1)}
    />
  );
}

// One action state for both forms: whichever ran last wins. (Two separate
// states let a stale redeem result hide every later manual lookup.)
async function rewardAction(
  prev: RewardCardState,
  formData: FormData
): Promise<RewardCardState> {
  return formData.get("intent") === "redeem"
    ? redeemRewardAction(prev, formData)
    : lookupRewardAction(prev, formData);
}

function Validator({
  initialCode,
  initialState,
  onReset
}: {
  initialCode: string;
  initialState: RewardCardState;
  onReset: () => void;
}) {
  const [state, action] = useActionState(rewardAction, initialState);

  return (
    <div className="redeem">
      {state.status !== "found" && (
        <form className="redeem__lookup" action={action} noValidate>
          <input type="hidden" name="intent" value="lookup" />
          <label className="redeem__label" htmlFor="redeem-code">
            Código de la recompensa
          </label>
          <input
            id="redeem-code"
            name="code"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            defaultValue={initialCode}
            placeholder="Escanea el QR o escribe el código"
            className="redeem__input"
            autoFocus
          />
          <LookupButton />
          <ResultMessage state={state} />
        </form>
      )}

      {state.status === "found" && (
        <>
          <RewardCard reward={state.reward} outcome={state.outcome} redeemAction={action} />
          <button type="button" className="redeem__btn redeem__btn--ghost redeem__next" onClick={onReset}>
            Validar otro código
          </button>
        </>
      )}
    </div>
  );
}

type Found = Extract<RewardCardState, { status: "found" }>;

function RewardCard({
  reward,
  outcome,
  redeemAction
}: {
  reward: Found["reward"];
  outcome?: Found["outcome"];
  redeemAction: (formData: FormData) => void;
}) {
  const redeemable = reward.status === "issued";
  const where = redeemWhere(reward);
  return (
    <div className="redeem__card">
      <div className="redeem__head">
        <span className="redeem__mast">Recompensas · Canje</span>
        <span className="redeem__code">{reward.short_code}</span>
      </div>

      <h2 className="redeem__reward">{reward.reward_label}</h2>
      {reward.reward_description && (
        <p className="redeem__desc">{reward.reward_description}</p>
      )}

      <dl className="redeem__meta">
        <div>
          <dt>Estado</dt>
          <dd>
            <span className={`redeem__badge redeem__badge--${reward.status}`}>
              {STATUS_LABEL[reward.status] ?? reward.status}
            </span>
          </dd>
        </div>
        <div>
          <dt>Correo</dt>
          <dd>{reward.email}</dd>
        </div>
        {where && (
          <div>
            <dt>Dónde</dt>
            <dd>{where}</dd>
          </div>
        )}
        <div>
          <dt>Válido desde</dt>
          <dd>{tz(personalStart(reward))}</dd>
        </div>
        <div>
          <dt>Válido hasta</dt>
          <dd>{tz(reward.expires_at)}</dd>
        </div>
        {reward.redeemed_at && (
          <div>
            <dt>Canjeado</dt>
            <dd>{tz(reward.redeemed_at)}</dd>
          </div>
        )}
      </dl>

      {redeemable ? (
        <form action={redeemAction} className="redeem__redeem">
          <input type="hidden" name="intent" value="redeem" />
          <input type="hidden" name="code" value={reward.short_code} />
          <input
            name="notes"
            type="text"
            placeholder="Nota (opcional)"
            className="redeem__input redeem__input--notes"
            autoComplete="off"
          />
          <RedeemButton />
        </form>
      ) : outcome === "redeemed_now" ? (
        <p className="redeem__stamp" role="status">
          Canje registrado ahora · {tz(reward.redeemed_at) || "entrega la recompensa"}
        </p>
      ) : reward.status === "redeemed" ? (
        <p className="redeem__refused" role="alert">
          Ya canjeado el {tz(reward.redeemed_at) || "—"}. No entregues la recompensa.
        </p>
      ) : (
        <p className="redeem__closed" role="alert">
          Esta recompensa expiró. No entregues la recompensa.
        </p>
      )}
    </div>
  );
}

function LookupButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="redeem__btn redeem__btn--ghost"
      disabled={pending}
    >
      {pending ? "Validando…" : "Validar"}
    </button>
  );
}

function RedeemButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="redeem__btn redeem__btn--primary"
      disabled={pending}
    >
      {pending ? "Canjeando…" : "Canjear recompensa"}
    </button>
  );
}

function ResultMessage({ state }: { state: RewardCardState }) {
  if (state.status === "not_found")
    return (
      <p className="redeem__msg" role="alert">
        Código no encontrado.
      </p>
    );
  if (state.status === "locked")
    return (
      <p className="redeem__msg" role="alert">
        La sesión de barra expiró. Recarga la página e ingresa el código de la barra.
      </p>
    );
  if (state.status === "unauthorized")
    return (
      <p className="redeem__msg" role="alert">
        Sesión de barra no válida.
      </p>
    );
  if (state.status === "unconfigured")
    return (
      <p className="redeem__msg" role="alert">
        El canje no está configurado. Avisa a administración.
      </p>
    );
  if (state.status === "error")
    return (
      <p className="redeem__msg" role="alert">
        {state.message}
      </p>
    );
  return null;
}
