# Deriva Companion native development

Both Capacitor 8 projects are checked in. The shared identifier is
`cl.derivastudio.companion`. Confirm ownership before creating store records.
The development shells load https://app.derivastudio.cl and can reach real
accounts. Use isolated fixtures for transaction tests.

## Local setup

Use Node 24, Xcode with a simulator SDK (deployment target iOS 15), or JDK 21
with Android platform 36 and matching build tools (minimum API 24). Point
`ANDROID_HOME` at the installed SDK. For Android authentication, provision the
matching Firebase app and signing fingerprints through the approved project
owner. Keep `android/app/google-services.json` and signing material local.
Google native dependencies are enabled in `android/variables.gradle`.

```sh
npm ci
npx cap sync
xcodebuild -project ios/App/App.xcodeproj -scheme App -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
(cd android && ./gradlew assembleDebug)
```

Run `npx tsx scripts/companion-icons.ts` after approved changes to the shared
isotipo. The script exports Android launcher resources and PWA PNGs.
Use `npx cap open ios` or `npx cap open android` for device testing.

Capacitor copies `native-shell/` into both bundles. Its inert entry point
keeps Next.js server output out of the packages. The bundled offline page is rendered from the existing Companion component.
Regenerate it with `npx tsx --tsconfig tsconfig.test.json scripts/native-offline.tsx`
before sync when that component or the host changes. It retries on reconnect
and does not cache a member session or issue codes offline. Never point webDir at .next. See [mobile readiness](READINESS.md)
before distribution. The [May handoff](NEXT-SESSION.md) is historical.

## Per-deploy sync

Livehost means **the web deploy IS the app update for the WebView contents**.
The native shell only needs a rebuild when:

- Capacitor plugins are added/removed/upgraded
- Native config changes (Info.plist, AndroidManifest.xml, entitlements)
- App Store / Play Store metadata (icon, splash, version) changes

When that happens:

```bash
npx cap sync          # copies plugin native code into ios/ and android/
npx cap open ios      # build & archive in Xcode → TestFlight
npx cap open android  # build → upload to Play Console
```

## Open engineering items before TestFlight

1. **Firebase Phone Auth inside WebView** — ✅ code swap done. `@capacitor-firebase/authentication`
   is installed; `src/auth/provider.tsx` branches on `Capacitor.isNativePlatform()`
   for all 4 phone methods (signIn/verify + link/verifyLink). Native path uses
   `skipNativeAuth:true` so the web JS SDK stays authoritative for auth state.

   **3 manual prerequisites before native phone auth actually works:**

   a. **Generate APNS Authentication Key** (developer.apple.com):
      - Account → Certificates, Identifiers & Profiles → **Keys** → +
      - Name: "Deriva APNS Auth Key"
      - Check **Apple Push Notifications service (APNs)**
      - Download the `.p8` file (you can only download ONCE; back it up)
      - Note the **Key ID** and your **Team ID** (`7XGTNY336J`)

   b. **Upload APNS key to Firebase Console**:
      - Project Settings → **Cloud Messaging** tab → iOS app configuration
      - Under **APNs Authentication Key** → Upload the `.p8`
      - Enter Key ID + Team ID

   c. **Add iOS capabilities in Xcode**:
      - `npx cap open ios` → App target → **Signing & Capabilities**
      - **+ Capability** → **Push Notifications**
      - **+ Capability** → **Background Modes** → check **Remote notifications**
      - Rebuild + reinstall on a real iPhone (the iOS Simulator can NOT
        receive APNS pushes — phone auth will fail in Sim no matter what).

   **iOS Simulator note:** Phone auth requires APNS, which the Simulator can't
   receive. Phone auth must be tested on a real device via Xcode (Run on
   connected iPhone) or TestFlight.

1b. **Google SSO inside WebView** — ✅ code swap done. Google blocks OAuth
   sign-in from WebViews (disallowed_useragent policy), so the web SDK popup
   throws there. `signInWithGoogle` + `linkProvider("google.com")` branch on
   `isNative` and call `FirebaseAuthentication.signInWithGoogle()` (native
   GIDSignIn on iOS), then sign in to the web JS SDK with the returned
   OAuth credential.

   **Manual prerequisites for iOS Google sign-in to actually work:**

   a. **Register an iOS app in Firebase Console** (Project Settings → Your
      apps → Add app → iOS) with bundle ID `cl.derivastudio.companion`.
   b. **Download `GoogleService-Info.plist`** from the Firebase Console.
   c. **Add to Xcode**: in Xcode, drag the plist into `ios/App/App/`. Check
      "Copy items if needed" + add to the App target. Commit the file.
   d. **URL Scheme**: open the plist, copy the value of `REVERSED_CLIENT_ID`
      (looks like `com.googleusercontent.apps.XXXX-XXXX`). In Xcode → App
      target → Info tab → URL Types → +, paste it as the URL Scheme.
   e. Rebuild. The OAuth iOS client ID auto-provisions when you add the iOS
      app — no extra step in Firebase Console Google provider settings.

   **Apple SSO** is intentionally still on the web-popup path. To swap, add
   Sign in with Apple capability + Services ID + entitlement file. Defer
   until there's demand.
2. **Backend CORS** — verify the actual origin in a signed test build.
   Hosted and bundled origins differ. Revalidate each API and sign-in redirect
   before any production change. Apply the current machine cloud policy.
3. **Deep links** — serve `apple-app-site-association` (no extension,
   `application/json`) from `derivastudio.cl/.well-known/` and
   `assetlinks.json` likewise. Both need the real Team ID + SHA-256 cert
   fingerprint generated above.
4. **Push notifications** — `@capacitor/push-notifications` + an FCM project
   (separate from the Auth project). Defer until there's an actual push use
   case (order ready? Apertura day?).
5. **Safe-area sweep** — 11 routes use static top/bottom padding instead of
   `env(safe-area-inset-*)`. They render fine in Mobile Safari (URL bar
   absorbs the inset) but will clip the notch / home-indicator in a Capacitor
   WebView. Routes: all 6 `/ingresar/*` steps, `/inicio`, `/canjear/[rewardId]`,
   `/carta/[id]`, `/offline`, `/verificar-email`. `/canjear` and `/offline`
   also use `100vh` instead of `100dvh`.
6. **Analytics blind spot** — `@vercel/analytics` and `@vercel/speed-insights`
   are web-only; native sessions either need a different channel or must be
   acknowledged as out-of-scope for product analytics.
7. **Identity reconciliation** — see
   `project_companion_identity_reconciliation.md`. More painful on native:
   email-list members tapping the Apertura email deep link will land in a
   phone-first onboarding flow with no email-to-account bridge.
