import { HttpResponse, http } from "msw";
import {
  fixtureActivityLedger,
  fixtureActivityPreview,
  fixtureBalance,
  fixtureFavorites,
  fixtureIdentity,
  fixtureMember,
  fixtureMemberProfileView,
  fixtureReconciledMember,
  fixtureRewardsDetailed
} from "./data";

const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
const url = (path: string) => `${base}${path}`;
const pattern = (path: string) => url(path).replace(/\/:[^/]+/g, "/*");

// =============================================================================
// Canonical routes — shapes match openapi.yaml exactly.
// =============================================================================
const canonicalHandlers = [
  // /me — canonical MemberSelfProfile (Member + user_id + linked_providers).
  http.get(url("/me"), () =>
    HttpResponse.json({
      ...fixtureMember,
      user_id: fixtureIdentity.user_id,
      linked_providers: fixtureIdentity.linked_providers
    })
  ),
  http.patch(url("/me"), async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({
      ...fixtureMember,
      ...body,
      user_id: fixtureIdentity.user_id,
      linked_providers: fixtureIdentity.linked_providers
    });
  }),

  // /me/identity — IdentitySummary (user_id, verified flags, linked_providers).
  http.get(url("/me/identity"), () => HttpResponse.json(fixtureIdentity)),

  // Identity mutations. Dev defaults to happy-path; flip the `?conflict=`
  // query param on the dev page (or temporarily edit here) to exercise the
  // 409 IdentityConflict surfaces.
  http.post(url("/me/email"), async ({ request }) => {
    const body = (await request.json()) as { email?: string };
    // Cheap conflict-fuzz: emails starting with "taken+" return 409.
    if (typeof body.email === "string" && body.email.toLowerCase().startsWith("taken+")) {
      return HttpResponse.json(
        {
          code: "email_taken",
          message: "Este email ya tiene cuenta.",
          suggestion: "use-other-method",
          conflict_field: "email"
        },
        { status: 409 }
      );
    }
    return HttpResponse.json({ queued: true, email: body.email ?? "" }, { status: 202 });
  }),

  // Phone preflight — backend no longer creates an OTP session. Firebase
  // owns OTP. Backend returns 202 { ready: true } or 409 IdentityConflict.
  http.post(url("/me/phone"), async ({ request }) => {
    const body = (await request.json()) as { phone?: string };
    if (typeof body.phone === "string" && body.phone.includes("0000")) {
      return HttpResponse.json(
        {
          code: "phone_taken",
          message: "Este número ya tiene cuenta.",
          suggestion: "use-other-method",
          conflict_field: "phone"
        },
        { status: 409 }
      );
    }
    return HttpResponse.json({ ready: true }, { status: 202 });
  }),

  // Phone confirm — after Firebase OTP and forced ID-token refresh, the
  // backend reads phone_number off the bearer and binds it. Returns the
  // new LinkedProvider row. In dev we return a synthetic linked entry that
  // mirrors the seeded identity shape. /me/phone/confirm is POST-only.
  http.post(url("/me/phone/confirm"), () =>
    HttpResponse.json({
      provider: "phone",
      subject: "+56912344421",
      verified_at: new Date().toISOString(),
      linked_at: new Date().toISOString()
    })
  ),

  http.post(url("/me/link-provider"), async ({ request }) => {
    const body = (await request.json()) as { provider?: string };
    if (body.provider === "google.com") {
      // Already linked in fixtureIdentity — simulate a provider_taken conflict.
      return HttpResponse.json(
        {
          code: "provider_taken",
          message: "Este método ya está conectado a otra cuenta.",
          suggestion: "use-other-method",
          conflict_field: "provider"
        },
        { status: 409 }
      );
    }
    return new HttpResponse(null, { status: 201 });
  }),
  http.delete(pattern("/me/link-provider/:provider"), () => {
    // Block disconnecting the only remaining provider.
    if (fixtureIdentity.linked_providers.length <= 1) {
      return HttpResponse.json(
        {
          code: "last_method_cant_remove",
          message: "Este es tu único método de ingreso.",
          suggestion: "contact-support",
          conflict_field: "provider"
        },
        { status: 409 }
      );
    }
    return new HttpResponse(null, { status: 204 });
  }),

  http.get(url("/me/balance"), () => HttpResponse.json(fixtureBalance)),

  http.post(url("/me/member-qr-token"), () =>
    HttpResponse.json({
      token: `fake-hmac-${Math.random().toString(36).slice(2, 10)}`,
      expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      backup_code: fixtureMember.member_qr_backup_code ?? fixtureMember.member_code
    })
  ),

  // Canonical RewardRedemptionTokenResponse — { token, expires_at, short_code }
  // per the updated openapi.yaml (migration 007). short_code uses the Crockford
  // alphabet (2-9, A-H, J-N, P-Z) — 4 characters.
  http.post(pattern("/me/rewards/:id/redemption-token"), ({ params }) => {
    const slug = String(params.id ?? "x").toLowerCase();
    const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let shortCode = "";
    for (let i = 0; i < 4; i++) {
      shortCode += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return HttpResponse.json({
      token: `rwd-${slug}-${Math.random().toString(36).slice(2, 8)}`,
      expires_at: new Date(Date.now() + 60 * 1000).toISOString(),
      short_code: shortCode
    });
  }),

  http.delete(pattern("/me/favorites/:id"), () => new HttpResponse(null, { status: 204 })),

  // /members — canonical Member.
  http.post(url("/members"), () => HttpResponse.json(fixtureMember, { status: 201 })),
  http.post(pattern("/members/:id/favorites"), async ({ request, params }) => {
    const body = (await request.json()) as { item_id: string };
    return HttpResponse.json(
      { member_id: String(params.id ?? ""), item_id: body.item_id },
      { status: 201 }
    );
  }),
];

// =============================================================================
// UI-only routes — not in canonical contract; MSW dev-only convenience.
// =============================================================================
const uiOnlyHandlers = [
  // Member self-service surfaces beyond the canonical /me.
  http.get(url("/me/profile"), () => HttpResponse.json(fixtureMemberProfileView)),
  http.get(url("/me/rewards"), () =>
    HttpResponse.json({ rewards: fixtureRewardsDetailed, total: fixtureRewardsDetailed.length })
  ),
  http.get(url("/me/activity/preview"), () =>
    HttpResponse.json({ entries: fixtureActivityPreview, month_summary: "MAYO · +487 pts" })
  ),
  http.get(url("/me/activity/ledger"), () =>
    HttpResponse.json({
      entries: fixtureActivityLedger,
      summary: "12 VISITAS EN MAYO · 487 PUNTOS GANADOS"
    })
  ),
  http.get(url("/me/favorites"), () => HttpResponse.json(fixtureFavorites)),

  // §3.5 campaign-token reconciliation. Mock doesn't validate signatures —
  // accepts any token. Two reserved strings simulate error branches:
  //   "expired" → 410 Gone
  //   "invalid" → 404 Not Found
  http.post(url("/me/redeem-campaign-token"), async ({ request }) => {
    const body = (await request.json()) as { token?: string };
    const token = body.token ?? "";
    if (token === "expired") {
      return HttpResponse.json({ error: "token_expired" }, { status: 410 });
    }
    if (token === "invalid") {
      return HttpResponse.json({ error: "token_invalid" }, { status: 404 });
    }
    return HttpResponse.json({
      matched: true,
      email: fixtureReconciledMember.email,
      first_name: fixtureReconciledMember.first_name
    });
  })
];

export const handlers = [...canonicalHandlers, ...uiOnlyHandlers];
