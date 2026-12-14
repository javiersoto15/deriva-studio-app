"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { purchasingAPI, PurchasingRequestError, type PurchasingAPI } from "../../../../src/kitchen-purchasing/client";
import { errorMessage } from "../../../../src/kitchen-purchasing/copy";
import type { Settings } from "../../../../src/kitchen-purchasing/types";
import { InvoicesView } from "./InvoicesView";
import { PricesView } from "./PricesView";
import { ReceiptsView } from "./ReceiptsView";
import { RecipesView } from "./RecipesView";
import { SalesView } from "./SalesView";
import { ContributionView } from "./ContributionView";
import { CostsView } from "./CostsView";
import { SettingsView } from "./SettingsView";
import { Banner, Loading } from "./ui";

export const TABS = [
  { id: "facturas", label: "Facturas" },
  { id: "recepciones", label: "Recepciones" },
  { id: "precios", label: "Precios" },
  { id: "recetas", label: "Recetas y porción" },
  { id: "costos", label: "Costos de carta" },
  { id: "ventas", label: "Ventas" },
  { id: "contribucion", label: "Contribución" },
  { id: "ajustes", label: "Ajustes" },
] as const;
export type TabId = (typeof TABS)[number]["id"];

export type Route = { tab: TabId; invoice?: string; salesImport?: string; dish?: string; dishView?: "historial" };

function readRoute(): Route {
  if (typeof window === "undefined") return { tab: "facturas" };
  const q = new URLSearchParams(window.location.search);
  const tab = TABS.find((t) => t.id === q.get("tab"))?.id ?? "facturas";
  return {
    tab,
    invoice: q.get("factura") ?? undefined,
    salesImport: q.get("importacion") ?? undefined,
    dish: q.get("plato") ?? undefined,
    dishView: q.get("vista") === "historial" ? "historial" : undefined,
  };
}
function writeRoute(r: Route) {
  const q = new URLSearchParams();
  q.set("tab", r.tab);
  if (r.invoice) q.set("factura", r.invoice);
  if (r.salesImport) q.set("importacion", r.salesImport);
  if (r.dish) q.set("plato", r.dish);
  if (r.dish && r.dishView) q.set("vista", r.dishView);
  window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
}

export function PurchasingWorkspace({
  accountEmail = "",
  api = purchasingAPI,
  initialRoute,
}: {
  accountEmail?: string;
  api?: PurchasingAPI;
  initialRoute?: Route;
}) {
  const [route, setRouteState] = useState<Route>(initialRoute ?? { tab: "facturas" });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [access, setAccess] = useState<"loading" | "ok" | "forbidden" | "error">("loading");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!initialRoute) setRouteState(readRoute());
  }, [initialRoute]);

  const navigate = useCallback((r: Route) => {
    setRouteState(r);
    if (typeof window !== "undefined") writeRoute(r);
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings(s);
      setAccess("ok");
    } catch (e) {
      if (e instanceof PurchasingRequestError && (e.status === 403 || e.status === 401)) setAccess("forbidden");
      else setAccess("error");
      setError(errorMessage(e));
    }
  }, [api]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  // On phones the tab strip scrolls sideways; keep the current tab visible.
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabsRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && active) nav.scrollLeft = Math.max(0, active.offsetLeft - nav.offsetLeft - 16);
  }, [route.tab, access]);
  if (access === "loading") return <main className="kp-main"><Loading label="Abriendo compras…" /></main>;
  if (access === "forbidden")
    return (
      <main className="kp-main">
        <h1 className="kp-title">Compras de cocina</h1>
        <Banner tone="blocking" title="Sin permiso">
          {error} Compras de cocina es para encargadas y dueña.
        </Banner>
      </main>
    );
  if (access === "error")
    return (
      <main className="kp-main">
        <h1 className="kp-title">Compras de cocina</h1>
        <Banner
          tone="blocking"
          title="No pudimos abrir compras"
          actions={
            <button className="stock-button stock-button--outline" onClick={() => { setAccess("loading"); void loadSettings(); }}>
              Reintentar
            </button>
          }
        >
          {error}
        </Banner>
      </main>
    );


  return (
    <main className="kp-main">
      <div className="kp-heading">
        <div>
          <p className="stock-mono kp-kicker">ADMIN · COCINA · COMPRAS</p>
          <h1 className="kp-title">Compras de cocina</h1>
        </div>
        <p className={`kp-sync ${settings?.stock_sync_enabled ? "kp-sync--on" : ""}`}>
          {settings?.stock_sync_enabled ? "Stock se suma al aprobar" : "Aprobar no mueve stock"}
        </p>
      </div>
      {accountEmail && <p className="kitchen-account">{accountEmail}</p>}
      <nav className="kp-tabs" aria-label="Secciones de compras" ref={tabsRef}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="kp-tab"
            aria-current={route.tab === t.id ? "page" : undefined}
            onClick={() => navigate({ tab: t.id })}
          >
            {t.label}
          </button>
        ))}
      </nav>
      <section className="kp-view">
        {route.tab === "facturas" && settings && (
          <InvoicesView
            api={api}
            settings={settings}
            invoiceId={route.invoice}
            onOpen={(id) => navigate({ tab: "facturas", invoice: id })}
            onBack={() => navigate({ tab: "facturas" })}
            onSettings={setSettings}
          />
        )}
        {route.tab === "recepciones" && <ReceiptsView api={api} onOpenInvoice={(id) => navigate({ tab: "facturas", invoice: id })} />}
        {route.tab === "precios" && <PricesView api={api} onOpenInvoice={(id) => navigate({ tab: "facturas", invoice: id })} />}
        {route.tab === "recetas" && <RecipesView api={api} onContribution={() => navigate({ tab: "contribucion" })} />}
        {route.tab === "costos" && (
          <CostsView
            api={api}
            dish={route.dish}
            dishView={route.dishView}
            onRoute={(dish, dishView) => navigate({ tab: "costos", dish, dishView })}
            onOpenInvoice={(id) => navigate({ tab: "facturas", invoice: id })}
            onRecipes={() => navigate({ tab: "recetas" })}
            onInvoices={() => navigate({ tab: "facturas" })}
          />
        )}
        {route.tab === "ventas" && (
          <SalesView
            api={api}
            importId={route.salesImport}
            onOpen={(id) => navigate({ tab: "ventas", salesImport: id })}
            onBack={() => navigate({ tab: "ventas" })}
            onUseInContribution={(id) => navigate({ tab: "contribucion", salesImport: id })}
          />
        )}
        {route.tab === "contribucion" && <ContributionView api={api} importId={route.salesImport} />}
        {route.tab === "ajustes" && settings && <SettingsView api={api} settings={settings} onSettings={setSettings} />}
      </section>
    </main>
  );
}
