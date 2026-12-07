import React from "react";
import { createRoot } from "react-dom/client";
import { PurchasingWorkspace } from "../../../app/(admin)/compras-cocina/_components/PurchasingWorkspace";

function Shell() {
  return (
    <div className="stock-shell kitchen-shell kp">
      <header className="kitchen-top">
        <a href="#">Admin</a>
        <nav aria-label="Inventarios">
          <a href="#">Stock de barra</a>
          <a href="#">Stock de cocina</a>
          <a href="#" aria-current="page">Compras de cocina</a>
        </nav>
        <button className="stock-text-button">Salir</button>
      </header>
      <PurchasingWorkspace accountEmail="manager@deriva.test" />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Shell />);
