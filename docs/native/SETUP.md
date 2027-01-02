# Deriva Companion native development

Both Capacitor 8 projects are checked in. The shared identifier is
`cl.derivastudio.companion`. Confirm ownership before creating store records.
The bundled build serves member routes locally. Both bundled and hosted
development builds can reach real accounts on the production API. Use isolated fixtures for transaction tests.

## Local setup

Use Node 24, Xcode with a simulator SDK (deployment target iOS 15), or JDK 21
with Android platform 36 and matching build tools (minimum API 24). Point
`ANDROID_HOME` at the installed SDK. For Android authentication, provision the
matching Firebase app and signing fingerprints through the approved project
owner. Keep `android/app/google-services.json` and signing material local.
Google native dependencies are enabled in `android/variables.gradle`.

```sh
npm ci
COMPANION_PUBLIC_ENV="$HOME/Project/DerivaStudio/10_webapp/.env.local" npm run native:sync
xcodebuild -project ios/App/App.xcodeproj -scheme App -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
(cd android && ./gradlew assembleDebug)
```

Run `npx tsx scripts/companion-icons.ts` after approved changes to the shared
isotipo. The script exports Android launcher resources and PWA PNGs.
Use `npx cap open ios` or `npx cap open android` for device testing.

## Launch artwork

Regenerate the native launch images after approved brand vector changes with
`npx tsx --tsconfig tsconfig.test.json scripts/native-launch.tsx`. This also
regenerates the opaque 1024 px iOS app icon and the 180 px Companion
touch icon used by the PWA and bundled HTML. The iOS storyboard and
Android through API 30 use the stacked lockup. Android 12+
uses the mark within the system splash mask. Keep the native window, splash
and pre-render HTML backgrounds aligned with the dark header (#2A1B13).
Use a fresh simulator installation to avoid the iOS launch image cache.
Check the transition through first paint with and without connectivity.

## Rebuilding the installed client

Run `npm run native:sync` after any member, asset, dependency or plugin change,
then rebuild each target. This compiles the shared member screens and the
native router to `dist/companion` and selects bundled mode for Capacitor.
The script reads only NEXT_PUBLIC_FIREBASE_API_KEY, AUTH_DOMAIN, PROJECT_ID
and APP_ID (all with the same NEXT_PUBLIC_FIREBASE_ prefix). These public
web settings do not register a native Firebase application.

Check the packaged capacitor.config.json has no server.url and compare the
packaged public/main.js, main.css and index.html with the generated files.
Check Android cold startup in airplane mode. Check iOS progresses past
“Abriendo Deriva…” into the signed-out welcome screen. Native JSON calls
use CapacitorHttp for the fixed Go API origin. No offline mutation is implied.

Plain `npx cap sync` restores the hosted development shell at
https://app.derivastudio.cl and overwrites the synced local bundle. Use it
only for hosted comparisons. The PWA continues to use Next.js. See
[mobile readiness](READINESS.md) for the release sequence.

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

   **Apple SSO** uses a native credential on iOS and a popup on the web.
   Set NEXT_PUBLIC_APPLE_SIGN_IN=true for build and sync only after provider
   registration and signing capabilities are ready. Leave disabled for QA
   without provider configuration. Android keeps its existing sign-in methods.
2. **Backend CORS** — verify the actual origin in a signed test build.
   Hosted and bundled origins differ. Revalidate each API and sign-in redirect
   before any production change. Apply the current machine cloud policy.
3. **Deep links** — the app.derivastudio.cl host serves both association
   routes under /.well-known/. Verify the Apple team prefix and configure
   COMPANION_ANDROID_CERT_SHA256 with comma-separated, colon-delimited release
   SHA-256 fingerprints. Missing or invalid configuration produces an empty
   Android association. Check signed OS routing after hosting both documents.
4. **Push notifications** — opt-in claim updates require the backend gateway
   described in the API repo's docs/push-delivery.md. Web builds require
   NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY. Native builds require NEXT_PUBLIC_NATIVE_PUSH=true
   and provisioned APNs or FCM. Android bundling also checks for the app's
   google-services.json. Keep all switches off until provisioned. Verify logout,
   permission withdrawal and device rotation using test identities before rollout.
5. **Safe-area sweep** — confirm the redesigned routes with the keyboard
   open and large text on both platforms, including the legal links below
   the sign-in form. Validate scroll access on small screens.
6. **Analytics blind spot** — `@vercel/analytics` and `@vercel/speed-insights`
   are web-only; native sessions either need a different channel or must be
   acknowledged as out-of-scope for product analytics.
7. **Identity reconciliation** — see
   `project_companion_identity_reconciliation.md`. More painful on native:
   email-list members tapping the Apertura email deep link will land in a
   phone-first onboarding flow with no email-to-account bridge.
