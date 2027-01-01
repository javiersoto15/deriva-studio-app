import type { Metadata } from "next";
import { MembersApp } from "./_components/MembersApp";
import "../stock/stock.css";
import "./miembros.css";

export const metadata: Metadata = {
  title: "Miembros",
  robots: { index: false, follow: false }
};

export default function MembersPage() {
  return <MembersApp />;
}
