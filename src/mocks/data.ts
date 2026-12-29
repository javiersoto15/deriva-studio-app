// Canned fixture data for Companion MVP (dev/MSW only).
// Shapes split into:
//   * fixture*Canonical — match openapi.yaml exactly.
//   * fixture*View      — UI-only enrichments.

import type { components } from "../api/schema";

type Member = components["schemas"]["Member"];
type BalanceResponse = components["schemas"]["BalanceResponse"];

// ---- Canonical Member (matches Member schema in openapi.yaml) ----
// Default fixture: verified phone, unverified email — the most common state
// for a phone-first signup that captured an email but hasn't confirmed it yet.
export const fixtureMember: Member = {
  id: "mem_javier",
  member_code: "487219",
  member_qr_backup_code: "487219",
  name: "Javier Soto",
  phone: "+56 9 1234 4421",
  phone_verified_at: "2026-04-04T10:00:00Z",
  email: "javier.soto@gmail.com",
  email_verified_at: null,
  preferred_language: "es",
  favorite_drink: "Cortado",
  milk_preference: "Avena",
  caffeine_preference: "Sin azúcar después de las 16",
  dietary_notes: "",
  birthday: "1994-03-14",
  favorite_pickup_time: "08:30",
  last_seen_at: "2026-05-09T08:42:00Z",
  created_at: "2026-04-04T10:00:00Z",
  updated_at: "2026-05-09T08:42:00Z",
  preferences: {
    favorite_drink: "Cortado",
    milk: "Avena",
    caffeine: "Sin azúcar después de las 16",
    favorite_pickup_time: "08:30"
  },
  notification_prefs: { transactional: true, marketing: false }
};

// ---- /me identity payload — augments Member with Deriva user_id +
// linked_providers per the new auth_identities + user_profiles model.
// Firebase UID is intentionally absent — never surfaced to the frontend.
export const fixtureIdentity: components["schemas"]["IdentitySummary"] = {
  user_id: "us_8e3c4d1b9a7f4e2c8d5a6b1f7c9e3a01",
  email_verified_at: null,
  phone_verified_at: "2026-04-04T10:00:00Z",
  linked_providers: [
    {
      provider: "phone",
      subject: "+56912344421",
      verified_at: "2026-04-04T10:00:00Z",
      linked_at: "2026-04-04T10:00:00Z"
    },
    {
      provider: "google.com",
      subject: "javier@gmail.com",
      verified_at: "2026-04-12T18:20:00Z",
      linked_at: "2026-04-12T18:20:00Z"
    }
  ]
};

// ---- §3.5 reconciled member shape (post-redeem-campaign-token success).
// Same as fixtureMember but with email + first_name populated as if the user
// had clicked through an Apertura email and the backend bridged identities. ----
export const fixtureReconciledMember: Member & { first_name: string } = {
  ...fixtureMember,
  email: "javier@derivastudio.cl",
  first_name: "Javier"
};

// ---- Canonical balance ----
export const fixtureBalance: BalanceResponse = {
  balance: 423,
  available_points: 423,
  lifetime_earned_points: 1240,
  lifetime_redeemed_points: 817,
  pending: 0,
  next_reward: {
    name: "Cortado de la casa",
    threshold_points: 700,
    points_remaining: 277
  },
  expires_oldest: "2026-09-09T00:00:00Z"
};

// ---- UI-only fixtures (not in canonical contract) ----

// Member profile augmentation for the UI Cuenta surface.
export const fixtureMemberProfileView = {
  id: fixtureMember.id,
  member_id: fixtureMember.member_code,
  display_name: fixtureMember.name,
  phone: fixtureMember.phone ?? "",
  phone_verified_at: fixtureMember.phone_verified_at,
  balance_points: 423,
  email: fixtureMember.email ?? "",
  email_verified_at: fixtureMember.email_verified_at,
  member_since: "2026-04-04",
  ritual: "Cortado · avena · sin azúcar después de las 16",
  favorite_drink: "Cortado",
  birthday: "14 de marzo",
  language: "Español",
  notifications: "Solo transaccionales",
  digital_receipts: true,
  origins_tasted: 0
};

export const fixtureRewardsDetailed = [
  {
    id: "free_modifier",
    name: "Free modifier or alternative milk",
    threshold_points: 150,
    icon: "cup",
    expiry_label: "SIN VENCIMIENTO",
    eligibility_label: "DISPONIBLE",
    points_cost: 150,
    reward_type: "item",
    item_quantity: 1,
    available: true
  },
  {
    id: "free_classic_coffee",
    name: "Free classic coffee drink",
    threshold_points: 600,
    icon: "milk",
    expiry_label: "SIN VENCIMIENTO",
    eligibility_label: "600 PUNTOS",
    points_cost: 600,
    reward_type: "item",
    item_quantity: 1,
    eligible_item_ids: ["americano", "capuccino"],
    available: false
  },
  {
    id: "free_pastry",
    name: "Free pastry or bakery item",
    threshold_points: 900,
    icon: "cup",
    expiry_label: "SIN VENCIMIENTO",
    eligibility_label: "900 PUNTOS",
    points_cost: 900,
    reward_type: "item",
    item_quantity: 1,
    available: false
  }
];

export const fixtureActivityPreview = [
  { id: "act_p1", label: "Flat white + medialuna", when: "JUE 09 MAY · 09:14", points: 62, tag: null as string | null },
  { id: "act_p2", label: "Cortado", when: "MAR 07 MAY · 16:42 · REG. POR PERSONAL", points: 34, tag: "staff" },
  { id: "act_p3", label: "Espresso doble", when: "LUN 06 MAY · 08:12", points: 28, tag: null as string | null }
];

export const fixtureActivityLedger = [
  {
    id: "led_1",
    at: "2026-05-09T09:14:00-04:00",
    label: "Flat white + medialuna",
    sub: "ESCANEADO EN BARRA",
    amount_clp: 6200,
    points: 62,
    state: "scanned" as const
  },
  {
    id: "led_2",
    at: "2026-05-07T16:42:00-04:00",
    label: "Cortado",
    sub: "REG. POR PERSONAL",
    amount_clp: null,
    points: 34,
    state: "staff" as const
  },
  {
    id: "led_3",
    at: "2026-05-07T16:42:30-04:00",
    label: "Recibo 2026-0431",
    sub: "SOLICITUD EN REVISIÓN · ENVIADA HOY",
    amount_clp: null,
    points: 48,
    state: "pending" as const
  },
  {
    id: "led_4",
    at: "2026-05-04T10:51:00-04:00",
    label: "Espresso doble + Coffee Flight",
    sub: "ESCANEADO · -$2.500 RECOMPENSA",
    amount_clp: null,
    points: 91,
    state: "scanned" as const
  }
];

export const fixtureFavorites = {
  saved: [
    { id: "fav_1", name: "Flat White", sub: "6 OZ · ENTERA · SIN AZÚCAR", price_clp: 3500 },
    { id: "fav_2", name: "Cortado de la casa", sub: "4 OZ · DOBLE SHOT", price_clp: 3200 },
    { id: "fav_3", name: "V60 filtrado del día", sub: "300 ML · ORIGEN ROTATIVO", price_clp: 3800 },
    { id: "fav_4", name: "Mate del estudio", sub: "RONDA COMPARTIDA", price_clp: 3800 }
  ],
  suggestions: [
    { id: "sug_1", name: "Cappuccino", sub: "Por tus flat whites de la mañana" },
    { id: "sug_2", name: "Medialuna de jamón", sub: "Pareja habitual del cortado" }
  ]
};
