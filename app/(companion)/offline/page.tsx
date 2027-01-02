"use client";

import { useLocale } from "next-intl";
import { ConnectionScreen, connectionButtonStyle } from "../../../src/companion/ui/ConnectionScreen";
import { connectionCopy } from "../../../src/companion/ui/connection-copy";
import type { Locale } from "../../../src/i18n/locale";

// Served by the service worker when a navigation fails, and rendered to
// native-shell/offline.html by scripts/native-offline.tsx. No network here.
export default function OfflinePage() {
  const copy = connectionCopy[useLocale() as Locale];
  return (
    <main style={{ display: "flex", flex: 1 }}>
      <ConnectionScreen
        title={copy.offline}
        body={copy.body}
        address={copy.address}
        action={
          <button type="button" style={connectionButtonStyle} onClick={() => window.location.reload()}>
            {copy.retry}
          </button>
        }
      />
    </main>
  );
}
