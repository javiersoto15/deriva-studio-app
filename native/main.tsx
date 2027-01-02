import { createRoot } from "react-dom/client";
import { createBrowserRouter, createMemoryRouter, redirect, type RouteObject, Navigate, Outlet, RouterProvider, useLocation, useRouteError } from "react-router";
import { useEffect } from "react";
import { PushNotifications } from "@capacitor/push-notifications";
import { companionPath, feedbackPath } from "../src/lib/companion-links";
import { App } from "@capacitor/app";
import { useAuth } from "../src/auth/provider";
import { isPublicPath } from "../src/auth/RequireAuth";
import Layout from "../app/(companion)/layout";
import Failure from "../app/(companion)/error";
import Loading from "../app/(companion)/loading";
import NotFound from "../app/(companion)/not-found";
import Welcome from "../app/(companion)/inicio/page";
import Offline from "../app/(companion)/offline/page";
import SignIn from "../app/(companion)/ingresar/page";
import Consent from "../app/(companion)/ingresar/consentimiento/page";
import Email from "../app/(companion)/ingresar/email/page";
import Phone from "../app/(companion)/ingresar/telefono/page";
import Preferences from "../app/(companion)/ingresar/preferencias/page";
import Verify from "../app/(companion)/ingresar/verificar/page";
import VerifyEmail from "../app/(companion)/verificar-email/page";
import { TodayScreen } from "../src/companion/screens/TodayScreen";
import { santiagoDay } from "../src/lib/santiago";
import Menu from "../app/(companion)/carta/page";
import HowPointsWork from "../app/(companion)/cartera/como-funciona/page";
import Wallet from "../app/(companion)/cartera/page";
import Code from "../app/(companion)/codigo/page";
import Account from "../app/(companion)/estudio/page";
import Favorites from "../app/(companion)/favoritos/page";
import Feedback from "../app/(companion)/feedback/page";
import Activity from "../app/(companion)/actividad/page";
import Earn from "../app/(companion)/sumar-visita/page";
import Redeem from "../app/(companion)/canjear/[rewardId]/page";
import { Detail } from "./detail";
import "../app/globals.css";
import "./fonts.css";

function Content() {
  const { pathname, search } = useLocation();
  const { status } = useAuth();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  useEffect(() => {
    if (!pending || status === "loading") return;
    if (pending.expires < Date.now()) {
      pending = undefined;
      return;
    }
    if (status === "anonymous" && !isPublicPath(pathname)) return;
    // Wait for onboarding to finish before resuming a protected link.
    if (status === "authenticated" && !isPublicPath(pathname)) {
      const path = pending.path;
      pending = undefined;
      if (path !== pathname + search) void router.navigate(path, { replace: true });
    }
  }, [status, pathname, search]);
  if (!isPublicPath(pathname) && status !== "authenticated") return <Loading />;
  return <Outlet key={pathname + search} />;
}

function RouteFailure() {
  const error = useRouteError();
  return <Failure error={error instanceof Error ? error : new Error("Route failed")} reset={() => location.reload()} />;
}

const routes: RouteObject[] = [{
  element: <Layout><Content /></Layout>,
  errorElement: <RouteFailure />,
  children: [
    { index: true, element: <Navigate to="/inicio" replace /> },
    { path: "index.html", element: <Navigate to="/inicio" replace /> },
    { path: "inicio", Component: Welcome },
    { path: "offline", Component: Offline },
    { path: "ingresar", Component: SignIn },
    { path: "ingresar/consentimiento", Component: Consent },
    { path: "ingresar/email", Component: Email },
    { path: "ingresar/telefono", Component: Phone },
    { path: "ingresar/preferencias", Component: Preferences },
    { path: "ingresar/verificar", Component: Verify },
    { path: "verificar-email", Component: VerifyEmail },
    { path: "hoy", Component: () => <TodayScreen today={santiagoDay(new Date())} /> },
    { path: "carta", Component: Menu },
    { path: "carta/:id", Component: Detail },
    { path: "carta/origen/:id", element: <Detail origin /> },
    { path: "cartera", Component: Wallet },
    { path: "cartera/como-funciona", Component: HowPointsWork },
    { path: "canjear/:rewardId", Component: Redeem },
    { path: "codigo", Component: Code },
    { path: "estudio", Component: Account },
    { path: "favoritos", Component: Favorites },
    { path: "feedback", Component: Feedback },
    { path: "feedback/:orderId", loader: ({ params }) => redirect(feedbackPath(params.orderId ?? null)) },
    { path: "actividad", Component: Activity },
    { path: "sumar-visita", Component: Earn },
    { path: "sumar-visita/estado", element: <Navigate to="/cartera" replace /> },
    { path: "*", Component: NotFound }
  ]
}];

// WKWebView starts on a custom scheme without a normal HTTPS history.
// Android keeps browser history so the system Back gesture works.
// Resolve the Android entry before rendering. A late index redirect can
// otherwise replace the URL just received from a cold-start intent.
if (location.protocol !== "capacitor:" && ["/", "/index.html"].includes(location.pathname)) {
  history.replaceState(history.state, "", "/inicio");
}
const router = location.protocol === "capacitor:"
  ? createMemoryRouter(routes, { initialEntries: ["/inicio"] })
  : createBrowserRouter(routes);

let pending: { path: string; expires: number } | undefined;

function openMemberLink(url: string) {
  const path = companionPath(url);
  if (!path) return;
  pending = isPublicPath(path.split("?")[0]) ? undefined : { path, expires: Date.now() + 10 * 60_000 };
  void router.navigate(path, { replace: true });
}

// Register first so a warm link wins over a delayed launch URL.
let opened = false;
void App.addListener("appUrlOpen", ({ url }) => {
  opened = true;
  openMemberLink(url);
}).then(async () => {
  const launch = await App.getLaunchUrl();
  if (!opened && launch?.url) openMemberLink(launch.url);
});
if (process.env.NEXT_PUBLIC_NATIVE_PUSH === "true") {
  void PushNotifications.addListener("pushNotificationActionPerformed", () => {
    openMemberLink("https://app.derivastudio.cl/actividad");
  });
}

void App.addListener("backButton", ({ canGoBack }) => {
  if (canGoBack) history.back();
  else void App.minimizeApp();
});
createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
