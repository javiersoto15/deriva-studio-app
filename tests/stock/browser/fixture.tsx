import React from "react";
import { createRoot } from "react-dom/client";
import { KitchenWorkspace } from "../../../app/(admin)/stock-cocina/_components/KitchenWorkspace";
import { SalonWorkspace } from "../../../app/(admin)/stock-salon/_components/SalonWorkspace";

const app = new URLSearchParams(location.search).get("app");
createRoot(document.getElementById("root")!).render(
  app === "salon" ? (
    <SalonWorkspace accountId="local-manager" initialLocation="storage" />
  ) : (
    <KitchenWorkspace accountId="local-manager" />
  ),
);
