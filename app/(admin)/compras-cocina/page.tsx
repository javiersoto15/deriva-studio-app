import type { Metadata } from "next";
import { PurchasingApp } from "./_components/PurchasingApp";
import "../stock/stock.css";
import "../stock-cocina/kitchen.css";
import "./compras.css";

export const metadata: Metadata = {
  title: "Compras de cocina",
  robots: { index: false, follow: false },
};

export default function KitchenPurchasingPage() {
  return <PurchasingApp />;
}
