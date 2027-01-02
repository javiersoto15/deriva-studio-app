# Companion mobile readiness • 2 January 2027

The main member boards have Paper approval. Confirm the updated account,
feedback, manager and receipt boards in [Paper](https://app.paper.design/file/01KPY2FP2KH33ASDC7SKRA10K7/Pa18)
and the launch screen and icon with Deriva Front before release. This is a source and
local build assessment. Production configuration and store distribution
remain unverified.

## Release order

1. **Deriva Front** — compare the implementation with the approved Paper screens.
   Cover Hoy offers, Carta and variants, favorites, reviews, wallet, activity,
   member identity, reward claim, errors and account recovery. Check English
   and Brazilian Portuguese expansion, keyboard, safe areas and screen readers.
   Keep the marketing and carta rules scoped. Obtain confirmation before release.
2. **Web and API** — test two isolated members plus staff against the same
   release pair. Earn once, retry by UUID and code, attempt a second owner,
   spend once via staff scan or fallback, then refresh wallet and history.
   Verify account switching and offline startup never expose a previous
   member's balance or a stale code. A timer reaching zero cannot confirm
   consumption. POST /me/rewards/{reward_id}/redemption-status now confirms a committed
   redemption before the app refreshes the wallet, profile and history.
   Roll out clients that send confirmed cost, quantity, eligible section
   and item IDs before enforcing those fields on the API. Refresh PWA tabs
   and retire older installed clients. Bodyless requests fail with 400.
   A changed offer returns 409 and takes the member back to the wallet.
   Apply migrations through 064 before enabling the updated clients.
3. **Native engineering** — use [bundled sync](SETUP.md) for signed-device
   acceptance. Verify auth persistence, navigation, localization, lost
   connectivity and recovery. Only hosted development uses server.url.
4. **Store readiness** — verify Google and phone sign-in on physical devices,
   APNs, Play Integrity, Apple sign-in parity, account deletion, deep links,
   privacy disclosures and signed release builds. Provide reviewer access and
   demonstrate mobile-specific utility. See [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)
   and [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111).
   Keep the PWA available if either native release is held.

## SumUp and loyalty

- The member submits a receipt code or UUID to POST /me/receipt-claims.
  The Go service uses [SumUp transaction lookup](https://developer.sumup.com/api/transactions/get/).
  A match establishes payment evidence. The signed-in Deriva member supplies
  identity. Preserve this pairing. Avoid guessing a member from amount or time.
- Award one point per full CLP 100 of eligible spend within seven days.
  Verify successful CLP payment, exclude tips including table-tip products,
  and respect refund and chargeback checks. Missing evidence must leave the
  ledger unchanged. Test CLP 5,950 gross less 500 tip and 450 table tip,
  yielding 50 points. Repeat with incomplete products and a second claimant.
- GET /me/rewards returns item rewards and eligibility. A 60-second QR or
  four-character fallback authorizes staff to submit POST /staff/redemptions.
  The member code alone and issuing a reward token do not spend points.
  Check the actual catalog and POS item mappings before announcing benefits.
- **Backend operations** — confirm migration 045_sumup_refund_reconciliation.sql
  and the deployed API version. Managers can list approved claims and
  reconcile one via /admin/refund-reconciliations/{claim_id}. Verify a
  controlled invocation route before enabling scheduling. Reverse unused
  points only, flag any shortfall and legacy claims for review. Replay after
  later earnings must leave them intact. Managers can acknowledge the current checked_at version with an audited
  note. This preserves the balance. The opt-in PostgreSQL runner reserves
  one batch of up to ten per UTC hour. No schedule has been activated. Stop the trigger on discrepancies and preserve the audit ledger.
- **Manager operations** — reward editing, receipt claims, loyalty
  analytics and pending account requests now have API routes. A member
  can request or withdraw manual review. Assign an operator and confirm
  identity and data removal procedures before publishing the feature.
  Only staff order attachment remains unavailable. Private order feedback uses
  approved receipt IDs from GET /me/orders/feedback-eligible. Each purchase
  accepts one submission. Operators must take the request and begin processing before external removal.
  A member can withdraw until begin succeeds. An owner can recover a stalled
  assignment after coordinating the handoff. Attest only after verified removal. The queue never deletes an identity itself.
  Place reviews use /me/reviews. Receipts remain the earning path.

## Evidence for this branch

Typecheck, 516 tests and the Next production build passed. The unsigned
iPhone 17 simulator app and API 36 Android debug APK launched the redesigned
welcome screen. Android also opened sign-in with Wi-Fi and data disabled.
Legal links were visible offline on API 36. The phone keyboard left the input and send action visible. Back dismissed the keyboard, then returned to welcome. The packages matched the local JavaScript, CSS and HTML byte for byte.
Neither packaged configuration had a hosted startup URL. No authenticated
device purchase, provider challenge or actual debit was attempted.

A simulator-only fixture rendered the real balance and receipt confirmation
components with sample data on both platforms. Android reported 56 px for
the balance, 76 px for earned points and 22 px for the unit. The feedback
route selected Puntos. Both regular packages matched the unmodified bundle
after the fixture run. This check did not require member authentication.

Fresh iPhone 17 simulator and Android API 36 emulator launch captures
showed the Deriva lockup and mark respectively. The Android offline notice
kept light text on a dark background through the welcome screen. The older
Android launch drawable was compiled but has no API 30 device check.

Clean installations on the iPhone 17 simulator and Android API 36
emulator showed the green Deriva mark on both home screens and launched
to the welcome screen. Both packages include the 180 px touch icon.
The Companion manifest advertises the maskable 512 px icon separately.
The public and admin manifests keep their existing icon sets. A physical
device PWA installation remains unverified.

The manager console request client and form serializer ran against the Go
API on loopback with local test identities and in-memory storage. All six
reads returned 401 when signed out, 403 for staff and 200 for manager and
owner. Reward creation with translations, price-only PATCH, deactivation,
member deletion submission, queue readback, assignment, release and withdrawal passed. This
exercise replaced Firebase identity only and did not exercise browser CORS.

The eligibility view uses localized menu names. Only free_pastry with bakery
and origin_tasting_access with event receive special localized labels in
the absence of item IDs. Unresolved scopes retain the counter fallback.

The StageShow walkthroughs have written steps and reduced-motion states.
See [rehearsal notes](../../src/companion/stageshow/REHEARSAL.md) for
outstanding automated findings.

Android Firebase Authentication failed to load without the package-specific
google-services.json. Do not distribute this debug build. Verify both
providers after registration. iOS emitted a Firebase Authentication runtime
message during launch and sign-in remains unverified. The iPhone simulator also rendered the offline
fallback when a separate test build targeted an unreachable loopback address. Neither store release is signed.

The bundled iPhone simulator retained English after reinstalling the clean
bundle over a simulator-only language selection fixture. Android retained
Portuguese after an offline cold start via an explicit sign-in intent. A warm
wallet intent while signed out returned to welcome. Both association routes
returned JSON with HTTP 200 from a local production build using the app host.
The unconfigured Android response was an empty list. Device OS association
and provider delivery are still pending. Firebase setup remains deferred.

The Go suite, vet, focused race checks and disposable Postgres checks passed.
The SumUp receipt sample and bonus constraints are documented in the backend
README under Receipt history and item bonuses. No customer awards, real refunds, production
migration or deployment were performed.

## Integrated verification

Web d0ac79e and Go 28495d0 were checked together. The manager request client
read the refund, feedback, analytics, reward, receipt and deletion queues
against a local API with synthetic identities. Assignment recovery rotated
the ID and preserved the processing timestamp. The prior assignment could
no longer attest to completion. A simulated attestation closed the request.

The actual purchase feedback form ran on an iPhone 17 simulator in English
and an Android API 36 emulator in Portuguese with a local response fixture.
The form preselected the purchase and confirmed the returned rating on both
targets. The restored packages matched all 39 files in the clean bundle.
The fixture did not verify live credentials or provider delivery.

The additional manager and purchase screens still require visual release
confirmation from Deriva Front. Keep provider and payment feature switches
off until their documented operational prerequisites have been verified.

## January 2 release rehearsal

Production still served the older manifest and its published API contract
lacked receipt history and redemption status. Reinstalling a production PWA
cannot install a feature branch. No production changes were made.

### PWA

Run `npm run build` then `npm run test:pwa` with Chrome installed. The build
renders the existing offline screen in three languages as a standalone document.
The loopback test installs the service worker, simulates a new release on
resume, disconnects the server, opens the receipts deep link and retries
online. The active page stays open during updates to protect in-progress
forms and codes. A fresh navigation loads the new client.

Before promotion, check the release pair in isolation. The previous web
client issues bodyless token requests. The new API requires the displayed
price, quantity and eligibility. Roll out the client request change before
strict enforcement, confirm old clients have refreshed, then enable the full
experience with the migrated API. Check the production manifest for 192 and
512 icons, then verify receipt history and committed redemption status.
If rolling back, restore a compatible client and API pair. Leave the additive
schema intact. The optional coffee pilot is a separate decision.

### Native distribution

Use the bundled sync in SETUP.md. Both targets use cl.derivastudio.companion,
version 1.0, build 1. Check version availability on the store tracks before
signing. The following local rehearsal produces unsigned artifacts. Keep
DERIVA_UPLOAD_* unset for this rehearsal.

```sh
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -disableAutomaticPackageResolution \
  CODE_SIGNING_ALLOWED=NO -archivePath "$PWD/tmp/Companion-unsigned.xcarchive" archive
(cd android && ./gradlew --no-daemon :app:bundleRelease :app:lintRelease)
python3 scripts/check-mobile-packages.py
```

Both packages matched 39 source bundle files. Android lint reported zero
errors and 30 warnings. Review the launcher assets, dependencies, backup
rules and manifest warnings before distribution. The Mac had an Apple
Development identity only. The archive and AAB are build evidence only.

For TestFlight, configure distribution signing for the correct team and
capabilities in Xcode, rebuild a signed archive and validate in Organizer.
For Play internal testing, inject DERIVA_UPLOAD_STORE_FILE (absolute path),
DERIVA_UPLOAD_STORE_PASSWORD, DERIVA_UPLOAD_KEY_ALIAS and DERIVA_UPLOAD_KEY_PASSWORD
from the signing environment. Never commit key material. Verify the signer
against the registered upload certificate and use the Play app-signing
fingerprint for website association. The Gradle release target rejects partial
signing configuration.

Keep both uploads pending until provider setup, signed-device sign-in,
account deletion, permissions, privacy disclosures and testing access are
verified. No Firebase provisioning was performed in this rehearsal.
