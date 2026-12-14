import React from "react";
import { createRoot } from "react-dom/client";
import { KitchenWorkspace } from "../../../app/(admin)/stock-cocina/_components/KitchenWorkspace";
import { PurchasingWorkspace } from "../../../app/(admin)/compras-cocina/_components/PurchasingWorkspace";

const q = new URLSearchParams(location.search);
const compras = q.get("app") === "compras";
const role = q.get("as") ?? "manager";
function Shell() {
  return (
    <div className={`stock-shell kitchen-shell${compras ? " kp" : ""}`}>
      <header className="kitchen-top">
        <a href="#">Admin</a>
        <nav aria-label="Inventarios">
          <a href="#">Stock de barra</a>
          <a href="#" aria-current={compras ? undefined : "page"}>Stock de cocina</a>
          <a href="#" aria-current={compras ? "page" : undefined}>Compras de cocina</a>
        </nav>
        <button className="stock-text-button">Salir</button>
      </header>
      {compras ? (
        <PurchasingWorkspace accountEmail={`${role}@deriva.test`} />
      ) : (
        <KitchenWorkspace accountId={`local-${role}`} accountEmail={`${role}@deriva.test`} initialView="recepciones" />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Shell />);
