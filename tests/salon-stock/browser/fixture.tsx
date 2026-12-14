import React from "react";
import { createRoot } from "react-dom/client";
import { SalonWorkspace } from "../../../app/(admin)/stock-salon/_components/SalonWorkspace";

const role = new URLSearchParams(location.search).get("as") === "staff" ? "staff" : "manager";
const loc = (new URLSearchParams(location.search).get("loc") ?? "fridge") as "fridge" | "storage" | "cleaning";
function Shell() {
  return (
    <div className="stock-shell salon-shell">
      <header className="salon-top">
        <a href="#">Admin</a>
        <nav aria-label="Inventario">
          <a href="#" aria-current="page">Stock Salón</a>
        </nav>
        <button className="stock-text-button">Salir</button>
      </header>
      <SalonWorkspace accountId={`local-${role}`} accountEmail={`${role}@deriva.test`} initialLocation={loc} />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Shell />);
