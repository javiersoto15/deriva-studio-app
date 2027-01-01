"use client";

import { ConnectionScreen, connectionButtonStyle } from "../../../src/companion/ui/ConnectionScreen";

// Served by the service worker when a navigation fails, and rendered to
// native-shell/offline.html by scripts/native-offline.tsx. No network here.
export default function OfflinePage() {
  return (
    <main style={{ display: "flex", flex: 1 }}>
      <ConnectionScreen
        title="Estás sin conexión."
        body="Revisa tu internet y vuelve a intentar. Tus puntos siguen en tu cuenta."
        action={
          <button type="button" style={connectionButtonStyle} onClick={() => window.location.reload()}>
            Volver a intentar
          </button>
        }
      />
    </main>
  );
}
