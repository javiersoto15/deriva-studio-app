import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";
import { Suspense, type ReactNode } from "react";
import { QueryProvider } from "../../src/api/QueryProvider";
import { CompanionLocaleProvider } from "../../src/i18n/CompanionLocaleProvider";
import { AuthProvider } from "../../src/auth/provider";
import { RequireAuth } from "../../src/auth/RequireAuth";
import { StartupGuard } from "../../src/companion/ui/StartupGuard";
import { OfflineStrip } from "../../src/ui/OfflineStrip";
import { PersistentTabBar } from "../../src/ui/PersistentTabBar";
import { ServiceWorkerRegistrar } from "../../src/ui/ServiceWorkerRegistrar";
import { Toaster } from "../../src/ui/Toaster";
import "../../src/design/tokens.css";
import "../../src/design/companion.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap"
});

// Phase 1E — companion routes are private (signed-in only) so search engines
// must not index them. The host-aware robots.ts already disallows app.* hosts;
// this is the second layer (per-route meta) for safety on shared hosts.
export const metadata: Metadata = {
  title: {
    default: "Tu Deriva",
    template: "%s · Deriva"
  },
  icons: { icon: { url: "/icon", type: "image/svg+xml" }, apple: "/brand/companion-180.png" },
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false }
  }
};

export default function CompanionLayout({ children }: { children: ReactNode }) {
  return (
    <CompanionLocaleProvider>
      <QueryProvider>
      <AuthProvider>
        {/* Auth guard — when Firebase status flips to "anonymous" on a
            protected route (background token-refresh failure, refresh-token
            expiry, account deleted, manual signOut from another tab), this
            clears the React Query cache and redirects to /inicio. Renders
            nothing. Wrapped in <Suspense> so its usePathname() use doesn't
            block PPR. */}
        <Suspense fallback={null}>
          <RequireAuth />
        </Suspense>
        <div className={`cmp ${bricolage.variable}`}>
          <StartupGuard />
          <OfflineStrip />
          <ServiceWorkerRegistrar />
          {/* Visually hidden until focused. */}
          <a href="#main-content" className="sr-only-focusable">
            Saltar al contenido
          </a>
          <div id="main-content" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
            {children}
          </div>
          {/* At layout level so it survives navigation between tabs. It reads
              usePathname(), which needs the Suspense boundary under
              cacheComponents. */}
          <Suspense fallback={null}>
            <PersistentTabBar />
          </Suspense>
          <Toaster />
        </div>
      </AuthProvider>
      </QueryProvider>
    </CompanionLocaleProvider>
  );
}
