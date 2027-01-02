import { Eyebrow } from "../../../src/ui/Eyebrow";
import Link from "next/link";

export default function AdminHomePage() {
  return (
    <main style={{ padding: 24 }}>
      <Eyebrow>Admin · Consola</Eyebrow>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        Próximamente: staff, menú.
      </p>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        {/* Full load: /staff has its own geolocation Permissions-Policy. */}
        <a href="/staff">Abrir Mi jornada →</a>
      </p>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        <Link href="/stock">Abrir Stock de barra →</Link>
      </p>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        <Link href="/stock-cocina">Abrir Stock de cocina →</Link>
      </p>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        <Link href="/compras-cocina">Abrir Compras de cocina →</Link>
      </p>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        <Link href="/stock-salon">Abrir Stock Salón →</Link>
      </p>
      <p style={{ marginTop: 16, fontFamily: "var(--font-mono), monospace" }}>
        <Link href="/miembros">Abrir Miembros →</Link>
      </p>
    </main>
  );
}
