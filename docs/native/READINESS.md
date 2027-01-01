# Companion mobile readiness • 31 December 2026

Sources checked against web 5be88fa and Go 0085766. This is a source and
local build assessment. Production configuration and store distribution
remain unverified.

## Release order

1. **Deriva Front** — review the Spanish-first member journey in Paper.
   Cover Hoy offers, Carta and variants, favorites, reviews, wallet, activity,
   member identity, reward claim, errors and account recovery. Check English
   and Brazilian Portuguese expansion, keyboard, safe areas and screen readers.
   Keep the marketing and carta rules scoped. Obtain confirmation before release.
2. **Web and API** — test two isolated members plus staff against the same
   release pair. Earn once, retry by UUID and code, attempt a second owner,
   spend once via staff scan or fallback, then refresh wallet and history.
   Verify account switching and offline startup never expose a previous
   member's balance or a stale code. A timer reaching zero cannot confirm
   consumption. The app needs a server-confirmed redemption result and
   immediate balance refresh. Check closed, expired and already-used states.
3. **Native engineering** — treat the hosted Capacitor projects as development
   builds. [Capacitor configuration](https://capacitorjs.com/docs/config)
   reserves server.url for live reload. Keep the existing Next.js site as
   the PWA. For distribution, build a bundled client for the member routes
   backed by the existing Go API. Prototype login, wallet and redemption
   first. Verify routing, cookie and bearer behavior, localization, network
   recovery and local startup before expanding. A static copy of .next
   cannot replace server rendering or host middleware.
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
  later earnings must leave them intact. A review-resolution workflow remains
  outstanding. Stop the trigger on discrepancies and preserve the audit ledger.
- **Pending API work** — internal/http/server.go still routes admin reward
  management, receipt-claim listing, analytics, staff order attachment and
  per-order feedback to notImplemented. Prioritize reward management and
  exception handling. Place reviews already use /me/reviews. Keep order
  attachment, prepaid packs and subscriptions separate until scoped.

## Evidence for this branch

Clean npm install from the repaired lock, typecheck, 451 frontend tests,
production build, local Companion-host HTTP checks for manifest and PNG sizes,
start page, offline page and service worker, both Capacitor syncs, and unsigned
iOS simulator compilation passed. Go tests passed for sumup, loyalty, rewards,
http and store. Staff redemption is exercised through HTTP tests. Android
Gradle 8.14.3 rejected Java 27 and the local SDK inventory contained only
command-line tools. No device sign-in, live charge, award, refund, production
migration or release was attempted.
