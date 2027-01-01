import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Loads } from "./MembersApp";
import { AdminError, adminFetch, LOCALES, number, useAdmin, type AdminReward, type Locale, type RewardCopy } from "./data";
import { draftErrors, draftOf, rewardBody, type RewardDraft } from "./rewardForm";

// The question replaces the last control in the sheet, so bring it above the
// fixed footer and keep the keyboard on it.
const reveal = (el: HTMLElement | null) => {
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: "center" });
};

const LANGUAGES: Record<Locale, string> = { "es-CL": "Español", en: "Inglés", "pt-BR": "Portugués" };

export function RewardsView() {
  const rewards = useAdmin<{ rewards: AdminReward[]; total: number }>("/admin/rewards");
  const [editing, setEditing] = useState<AdminReward | "new" | null>(null);
  const [saved, setSaved] = useState("");
  return (
    <Loads from={rewards}>
      {(data) => (
        <>
          <div className="mb-toolbar">
            <p className="mb-note">Lo que los miembros ven en Puntos, de menor a mayor costo.</p>
            <button type="button" className="stock-button stock-button--outline" onClick={() => { setSaved(""); setEditing("new"); }}>Nueva recompensa</button>
          </div>
          <p role="status" className={saved ? "mb-saved" : "stock-visually-hidden"}>{saved}</p>
          {data.rewards.length === 0 ? (
            <p className="mb-empty">Todavía no hay recompensas.</p>
          ) : (
            <>
              <div className="mb-head mb-row mb-row--reward" aria-hidden="true"><span>Puntos</span><span>Recompensa</span><span>Válida para</span><span>Estado</span><span /></div>
              <ul className="mb-list">
                {[...data.rewards].sort((a, b) => a.points_cost - b.points_cost).map((reward) => (
                  <li key={reward.id} className="mb-row mb-row--reward" data-inactive={!reward.active || undefined}>
                    <span className="stock-mono mb-num">{number(reward.points_cost)}</span>
                    <strong>
                      {reward.translations?.["es-CL"]?.name || reward.name}
                      {reward.item_quantity > 1 && ` × ${reward.item_quantity}`}
                    </strong>
                    <span className="mb-soft">{eligibility(reward) ? <><i>Válida para </i>{eligibility(reward)}</> : "Sin producto definido"}</span>
                    <span>{reward.active ? "Activa" : "Inactiva"}</span>
                    <button type="button" className="stock-text-button" aria-label={`Editar ${reward.name}`} onClick={() => { setSaved(""); setEditing(reward); }}>Editar</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {editing && (
            <RewardEditor
              reward={editing === "new" ? undefined : editing}
              onClose={() => setEditing(null)}
              onSaved={(message) => { setEditing(null); setSaved(message); rewards.reload(); }}
            />
          )}
        </>
      )}
    </Loads>
  );
}

function eligibility(reward: AdminReward): string {
  const parts = [reward.eligible_section, reward.eligible_item_ids?.join(", ")].filter(Boolean);
  return parts.join(": ");
}

function failure(error: unknown): string {
  const status = error instanceof AdminError ? error.status : 0;
  if (status === 409) return "Un miembro tiene abierto un código de esta recompensa. Espera un minuto y vuelve a guardar.";
  if (status === 400) return "El servidor no aceptó estos datos. Revisa los campos.";
  if (status === 404) return "Esta recompensa ya no existe. Cierra y actualiza la lista.";
  if (status === 401 || status === 403) return "Tu cuenta no puede guardar cambios. Sal y vuelve a entrar, o pide acceso.";
  return "No pudimos guardar. Revisa tu conexión e inténtalo otra vez.";
}

function RewardEditor({ reward, onClose, onSaved }: { reward?: AdminReward; onClose: () => void; onSaved: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<RewardDraft>(() => draftOf(reward));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const errors = tried ? draftErrors(draft) : {};
  useEffect(() => dialog.current?.showModal(), []);

  const set = (patch: Partial<RewardDraft>) => setDraft((value) => ({ ...value, ...patch }));
  const setCopy = (locale: Locale, patch: Partial<RewardCopy>) =>
    setDraft((value) => ({ ...value, copy: { ...value.copy, [locale]: { ...value.copy[locale], ...patch } } }));

  async function run(action: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      onSaved(message);
    } catch (problem) {
      setError(failure(problem));
      setBusy(false);
    }
  }

  function save(event: FormEvent) {
    event.preventDefault();
    setTried(true);
    if (busy || Object.keys(draftErrors(draft)).length) return;
    const body = rewardBody(draft, reward);
    if (reward && Object.keys(body).length === 0) return onClose();
    void run(
      () => adminFetch(reward ? `/admin/rewards/${encodeURIComponent(reward.id)}` : "/admin/rewards", { method: reward ? "PATCH" : "POST", body }),
      reward ? "Cambios guardados." : "Recompensa creada."
    );
  }

  return (
    <dialog ref={dialog} className="mb-sheet stock-shell" aria-labelledby="reward-title" onClose={onClose} onCancel={(event) => busy && event.preventDefault()}>
      <form onSubmit={save} noValidate>
        <header>
          <h2 id="reward-title">{reward ? "Editar recompensa" : "Nueva recompensa"}</h2>
          <button type="button" className="stock-text-button" disabled={busy} onClick={onClose}>Cerrar</button>
        </header>
        <div className="mb-sheet__body">
          <Field label="Nombre en español" error={errors.name}>
            {(props) => <input {...props} value={draft.copy["es-CL"].name} onChange={(e) => setCopy("es-CL", { name: e.target.value })} />}
          </Field>
          <div className="mb-pair">
            <Field label="Costo en puntos" error={errors.cost}>
              {(props) => <input {...props} className="stock-mono" inputMode="numeric" value={draft.cost} onChange={(e) => set({ cost: e.target.value })} />}
            </Field>
            <Field label="Cantidad que incluye" error={errors.quantity}>
              {(props) => <input {...props} className="stock-mono" inputMode="numeric" value={draft.quantity} onChange={(e) => set({ quantity: e.target.value })} />}
            </Field>
          </div>
          <label className="stock-check">
            <input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} />
            Activa: los miembros pueden verla y canjearla
          </label>
          <fieldset>
            <legend>Válida para</legend>
            <Field label="Sección" hint="Identificador de la carta, por ejemplo espresso. Déjalo vacío para no limitar.">
              {(props) => <input {...props} className="stock-mono" autoCapitalize="none" spellCheck={false} value={draft.section} onChange={(e) => set({ section: e.target.value })} />}
            </Field>
            <Field label="Productos" hint="Identificadores de la carta separados por coma, por ejemplo americano, cappuccino. Si no coinciden, el miembro no verá el nombre.">
              {(props) => <input {...props} className="stock-mono" autoCapitalize="none" spellCheck={false} value={draft.items} onChange={(e) => set({ items: e.target.value })} />}
            </Field>
          </fieldset>
          <details open={errors.copy ? true : undefined}>
            <summary>Textos e idiomas</summary>
            {errors.copy && <p className="stock-inline-error" role="alert">{errors.copy}</p>}
            {LOCALES.map((locale) => (
              <fieldset key={locale}>
                <legend>{LANGUAGES[locale]}</legend>
                {locale !== "es-CL" && (
                  <Field label="Nombre">{(props) => <input {...props} value={draft.copy[locale].name} onChange={(e) => setCopy(locale, { name: e.target.value })} />}</Field>
                )}
                <Field label="Cuando se puede canjear">{(props) => <input {...props} value={draft.copy[locale].available_label} onChange={(e) => setCopy(locale, { available_label: e.target.value })} />}</Field>
                <Field label="Cuando faltan puntos" hint="%d se reemplaza por el costo.">{(props) => <input {...props} value={draft.copy[locale].locked_label_template} onChange={(e) => setCopy(locale, { locked_label_template: e.target.value })} />}</Field>
                <Field label="Vencimiento">{(props) => <input {...props} value={draft.copy[locale].expiry_label} onChange={(e) => setCopy(locale, { expiry_label: e.target.value })} />}</Field>
              </fieldset>
            ))}
          </details>
          {reward && (deleting ? (
            <div className="stock-callout" role="group" aria-label="Eliminar recompensa" tabIndex={-1} ref={reveal}>
              <strong>¿Eliminar esta recompensa?</strong>
              <span>No se puede deshacer. Para dejar de ofrecerla sin perderla, desactívala.</span>
              <span className="mb-pair">
                <button type="button" className="stock-button stock-button--outline" disabled={busy} onClick={() => void run(() => adminFetch(`/admin/rewards/${encodeURIComponent(reward.id)}`, { method: "DELETE" }), "Recompensa eliminada.")}>Eliminar</button>
                <button type="button" className="stock-button stock-button--outline" disabled={busy} onClick={() => setDeleting(false)}>Conservar</button>
              </span>
            </div>
          ) : (
            <button type="button" className="stock-text-button mb-delete" onClick={() => setDeleting(true)}>Eliminar recompensa</button>
          ))}
        </div>
        <footer>
          {error && <p className="stock-inline-error" role="alert">{error}</p>}
          <button className="stock-button" disabled={busy}>{busy ? "Guardando…" : reward ? "Guardar cambios" : "Crear recompensa"}</button>
        </footer>
      </form>
    </dialog>
  );
}

type InputProps = { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined };

function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: InputProps) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="mb-field" data-error={error ? true : undefined}>
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} role={error ? "alert" : undefined}>{note}</p>}
    </div>
  );
}
