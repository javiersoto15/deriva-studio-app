import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Cómo funcionan los puntos"
};

export default function ComoFuncionaLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
