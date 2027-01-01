import type { CapacitorConfig } from "@capacitor/cli";

// The opt-in bundled client runs locally. Retain the hosted shell for comparison
// until both platforms have completed authenticated device acceptance.
const room = "#2A1B13"; // --c-room in src/design/companion.css
const bundled = process.env.COMPANION_BUNDLED === "1";

const config: CapacitorConfig = {
  appId: "cl.derivastudio.companion",
  appName: "Deriva",
  // Capacitor copies webDir even with server.url. Never bundle the Next server.
  webDir: bundled ? "dist/companion" : "native-shell",
  server: {
    ...(bundled ? {} : { url: "https://app.derivastudio.cl", errorPath: "offline.html" }),
    // iOS WebView is HTTPS by default. Android needs explicit allowlist for the
    // production host (cleartext stays off; we never want HTTP).
    androidScheme: "https",
    cleartext: false
  },
  ios: {
    // The shared screens apply their own safe-area insets.
    contentInset: "never",
    backgroundColor: room
  },
  android: {
    backgroundColor: room
  },
  plugins: {
    SplashScreen: {
      // Show the launch storyboard until the WebView's first paint, then fade
      // out. We don't want to hold the splash long — livehost first-paint is
      // usually <1s on LTE.
      launchShowDuration: 3000,
      launchAutoHide: true,
      backgroundColor: "#F4EDE6", // beige-100
      androidScaleType: "CENTER_CROP",
      showSpinner: false
    },
    // DARK describes the surface. Both plugins draw light status icons.
    SystemBars: { style: "DARK" },
    StatusBar: {
      overlaysWebView: true,
      style: "DARK",
      backgroundColor: room
    },
    Keyboard: {
      // "native" = the WebView resizes on keyboard open (matches mobile Safari
      // behavior). Required so the OTP grid and phone-number input don't get
      // covered.
      resize: "native",
      style: "DEFAULT"
    },
    FirebaseAuthentication: {
      // skipNativeAuth=true lets the native plugin handle ONLY the
      // platform-specific challenges (APNS silent push on iOS, Play Integrity
      // on Android) — it returns a credential, then we sign in to the web
      // Firebase JS SDK with that credential via signInWithCredential. This
      // keeps the web JS SDK as the single source of truth for auth state,
      // onAuthStateChanged, and getIdToken across both web + native.
      skipNativeAuth: true,
      // Phone: required because Google's reCAPTCHA backend 401s the
      //        capacitor://localhost WebView origin.
      // Google: required because Google blocks OAuth sign-in from WebViews
      //         (disallowed_useragent policy). Native plugin uses GIDSignIn
      //         on iOS / Google Sign-In SDK on Android — bypasses the popup.
      // Apple: deferred — needs Services ID + Sign in with Apple Xcode
      //        capability + entitlement file before it can ship.
      providers: ["phone", "google.com"]
    }
  }
};

export default config;
