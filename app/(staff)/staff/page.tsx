import type { Metadata } from "next";
import { StaffApp } from "./_components/StaffApp";
import "../../(admin)/stock/stock.css";
import "./staff.css";

export const metadata: Metadata = {
  title: "Mi jornada",
  alternates: { canonical: "https://admin.derivastudio.cl/staff" },
  robots: { index: false, follow: false }
};

export default function StaffHomePage() {
  return <StaffApp />;
}
