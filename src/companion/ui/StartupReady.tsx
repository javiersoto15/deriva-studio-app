"use client";

import { Capacitor } from "@capacitor/core";
import { useEffect } from "react";

/** Marks the app as started and lets the native launch image go. */
export function StartupReady() {
  useEffect(() => {
    (window as { __derivaReady?: boolean }).__derivaReady = true;
    document.documentElement.removeAttribute("data-deriva-start");
    if (!Capacitor.isNativePlatform()) return;
    void import("@capacitor/splash-screen")
      .then(({ SplashScreen }) => SplashScreen.hide())
      .catch(() => {
        // The launch image also hides on its own timer.
      });
  }, []);
  return null;
}
