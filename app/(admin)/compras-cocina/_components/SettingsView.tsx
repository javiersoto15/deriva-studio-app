"use client";
import { useState } from "react";
import { PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import { momentLabel } from "../../../../src/kitchen-purchasing/format";
import type { Settings } from "../../../../src/kitchen-purchasing/types";
import { Banner } from "./ui";

export function SettingsView({
  api,
  settings,
  onSettings,
}: {
  api: PurchasingAPI;
  settings: Settings;
  onSettings: (s: Settings) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "blocking" | "attention"; text: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const next = !settings.stock_sync_enabled;

  async function apply() {
    setBusy(true);
    setMessage(null);
    try {
      const updated = await api.updateSettings({ stock_sync_enabled: next, expected_revision: settings.revision });
      onSettings(updated);
      setConfirming(false);
      setMessage({ tone: "ok", text: "Guardado. Aplica solo a aprobaciones futuras." });
    } catch (e) {
      if (e instanceof PurchasingRequestError && e.status === 403)
        setMessage({ tone: "attention", text: "Solo la dueña puede cambiar este ajuste. Lo puedes ver, no editar." });
      else if (e instanceof PurchasingRequestError && e.code === "settings_revision" && e.problem?.latest_settings) {
        onSettings(e.problem.latest_settings);
        setConfirming(false);
        setMessage({ tone: "attention", text: "Alguien cambió este ajuste antes. Revisa el estado actual." });
      } else setMessage({ tone: "blocking", text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="kp-settings">
      <h2 className="kp-section-title">Ajustes</h2>
      <div className="kp-card">
        <div className="kp-setting-row">
          <div>
            <h3>Sumar al stock de cocina al aprobar</h3>
            <p className="kp-muted">
              {settings.stock_sync_enabled
                ? "Activado: aprobar una factura suma lo recibido al stock, después de revisar cada línea."
                : "Desactivado: aprobar registra precios y costos; el stock no se mueve."}
            </p>
            {settings.updated_by_name && settings.updated_at && (
              <p className="kp-muted kp-small">
                Cambiado por {settings.updated_by_name} el {momentLabel(settings.updated_at)}
              </p>
            )}
          </div>
          <span className={`kp-chip ${settings.stock_sync_enabled ? "kp-chip--ok" : "kp-chip--muted"}`}>
            {settings.stock_sync_enabled ? "Activado" : "Desactivado"}
          </span>
        </div>
        <p className="kp-small">Solo la dueña puede cambiarlo. Aplica solo a aprobaciones futuras.</p>
        {!confirming ? (
          <button className="stock-button stock-button--outline" onClick={() => setConfirming(true)}>
            {next ? "Activar sumar al stock" : "Desactivar sumar al stock"}
          </button>
        ) : (
          <div className="kp-confirm">
            <p>
              {next
                ? "Desde ahora, cada aprobación sumará lo recibido al stock de cocina. Las facturas ya aprobadas no cambian."
                : "Desde ahora, aprobar no moverá stock. Las facturas ya aprobadas no cambian."}
            </p>
            <div className="kp-row">
              <button className="stock-button" disabled={busy} onClick={() => void apply()}>
                {busy ? "Guardando…" : "Confirmar"}
              </button>
              <button className="stock-text-button" onClick={() => setConfirming(false)}>
                Cancelar
              </button>
            </div>
          </div>
        )}
        {message && <Banner tone={message.tone}>{message.text}</Banner>}
      </div>
    </div>
  );
}
