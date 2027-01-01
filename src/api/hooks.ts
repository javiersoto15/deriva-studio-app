"use client";

import { redemptionTerms } from "./redemption-terms";
import { companionFetch } from "./companion-fetch";
import { useEffect, useState } from "react";
import { watchRedemption, type RedemptionStatus } from "../companion/redemption-status";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client";
import { isPersistedPendingReview } from "../companion/review-submission";
import type { components } from "./schema";
import { getFirebaseAuth } from "../auth/firebase";

// =============================================================================
// Canonical types — sourced from openapi.yaml via openapi-typescript.
// Treat these as the source of truth. UI-only extensions live below.
// =============================================================================

export type Member = components["schemas"]["Member"];
export type MemberSelfProfile = components["schemas"]["MemberSelfProfile"];
export type PublicMenuView = components["schemas"]["PublicMenuView"];
export type PublicMenuSection = components["schemas"]["PublicMenuSection"];
export type PublicMenuItem = components["schemas"]["PublicMenuItem"];
export type ExecutiveMenu = components["schemas"]["ExecutiveMenu"];
export type CreateReceiptClaimRequest = components["schemas"]["CreateReceiptClaimRequest"];
export type ReceiptClaimResponse = components["schemas"]["ReceiptClaimResponse"];
export type ReviewSubmissionRequest = components["schemas"]["ReviewSubmissionRequest"];
export type LinkedProvider = components["schemas"]["LinkedProvider"];
export type IdentityConflict = components["schemas"]["IdentityConflict"];
export type AddEmailRequest = components["schemas"]["AddEmailRequest"];
export type AddPhoneRequest = components["schemas"]["AddPhoneRequest"];
export type LinkProviderRequest = components["schemas"]["LinkProviderRequest"];

// Extracts the typed IdentityConflict body from an openapi-fetch error, when
// the backend returned a 409 with the canonical shape. Returns null otherwise
// — caller can fall back to a generic error surface. Identity-mutation hooks
// run with meta.silent so the global QueryProvider toast does not preempt the
// inline manual-resolution UX defined in the conflict Paper artboards.
export function parseIdentityConflict(error: unknown): IdentityConflict | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { error?: IdentityConflict } & Partial<IdentityConflict>;
  const body = candidate.error ?? candidate;
  if (
    body &&
    typeof body === "object" &&
    typeof (body as IdentityConflict).code === "string" &&
    ["email_taken", "phone_taken", "provider_taken", "last_method_cant_remove"].includes(
      (body as IdentityConflict).code
    )
  ) {
    return body as IdentityConflict;
  }
  return null;
}

// =============================================================================
// UI-only shapes — endpoints not yet in the canonical contract.
// These are served by MSW in dev. Flag each hook that depends on them.
// =============================================================================

export type RewardDetailed = components["schemas"]["MyReward"];

export type MemberProfileView = {
  id: string;
  member_id: string;
  display_name: string;
  phone: string;
  phone_verified_at: string | null;
  balance_points: number;
  email: string;
  email_verified_at: string | null;
  member_since: string;
  ritual: string;
  favorite_drink: string;
  birthday: string;
  language: string;
  notifications: string;
  digital_receipts: boolean;
  origins_tasted: number;
};

export type ActivityPreviewEntry = {
  id: string;
  label: string;
  when: string;
  points: number;
  tag: string | null;
};

export type ActivityLedgerEntry = {
  id: string;
  at: string;
  label: string;
  sub: string;
  amount_clp: number | null;
  points: number;
  state: "scanned" | "staff" | "pending";
};

export type Favorite = { id: string; name: string; sub: string; price_clp: number };
export type Suggestion = { id: string; name: string; sub: string };
export type FavoritesResponse = { saved: Favorite[]; suggestions: Suggestion[] };

export type OriginCardView = {
  id: string;
  country: string;
  region: string;
  producer: string;
  variety: string;
  process: string;
  method: string;
  name_a: string;
  name_b: string;
  body: string;
  barista_note: string;
  barista_attrib: string;
};

export type ItemDetail = components["schemas"]["MenuItemView"];

// ---- Helper for plain-fetch endpoints not yet migrated to openapi-fetch. ----

export async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
  const headers = new Headers(init?.headers);
  const authHeaders = await firebaseAuthHeaders();
  for (const [key, value] of Object.entries(authHeaders)) {
    headers.set(key, value);
  }
  const res = await companionFetch(`${base}${path}`, { ...init, headers });
  if (!res.ok) {
    throw new Error(`${init?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

async function firebaseAuthHeaders(): Promise<Record<string, string>> {
  try {
    const current = getFirebaseAuth().currentUser;
    if (!current) return {};
    return { Authorization: `Bearer ${await current.getIdToken()}` };
  } catch {
    return {};
  }
}

// =============================================================================
// Hooks — typed via apiClient where the canonical contract covers the route.
// =============================================================================

// Backend: wired.
//
// Identity is treated as always-stale so we never paint outdated member_code
// or backup_code values after the backend changes them. Combined with the
// global refetchOnWindowFocus: true, the worst case is a single refetch on
// each tab focus — cheap, and the alternative was "stale for hours on a
// long-open tab".
export function useCurrentMember() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/me");
      if (error) throw error;
      return data;
    },
    staleTime: 0
  });
}

export function usePointsBalance() {
  return useQuery({
    queryKey: ["me", "balance"],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/me/balance");
      if (error) throw error;
      return data;
    },
    staleTime: 0,
    refetchOnWindowFocus: true
  });
}

export function useMemberQrToken() {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await apiClient.POST("/me/member-qr-token");
      if (error) throw error;
      return data;
    }
  });
}

// Backend: wired. Reward redemption token (60s TTL).
// `refetch` re-issues a new token; canonical response is { token, expires_at,
// short_code } per the updated openapi.yaml (migration 007).
export class RewardTermsChanged extends Error {}

export function useRedemptionToken(rewardId: string, confirmed: RewardDetailed | null) {
  const enabled = confirmed !== null;
  const client = useQueryClient();
  const [result, setResult] = useState<{ issued: number; status: RedemptionStatus }>();
  const issuance = useQuery({
    queryKey: ["me", "redemption-token", rewardId, confirmed && redemptionTerms(confirmed)],
    retry: false,
    queryFn: async () => {
      if (!confirmed) throw new Error("Reward confirmation required");
      const { data, error, response } = await apiClient.POST(
        "/me/rewards/{reward_id}/redemption-token",
        {
          params: { path: { reward_id: rewardId } },
          body: redemptionTerms(confirmed)
        }
      );
      if (response.status === 409) {
        void client.invalidateQueries({ queryKey: ["me", "rewards"] });
        throw new RewardTermsChanged();
      }
      if (error) throw error;
      return data;
    },
    enabled: Boolean(rewardId) && enabled,
    staleTime: 60_000,
    gcTime: 0,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false
  });
  const issued = issuance.dataUpdatedAt;
  const code = issuance.data;
  useEffect(() => {
    if (!code || !enabled || issuance.isFetching) return;
    return watchRedemption(code.expires_at, async (signal) => {
      const { data, error } = await apiClient.POST(
        "/me/rewards/{reward_id}/redemption-status",
        { params: { path: { reward_id: rewardId } }, body: { token: code.token }, signal }
      );
      if (error || !data) throw new Error("Redemption status unavailable");
      return data.status;
    }, (status) => {
      setResult({ issued, status });
      if (status === "redeemed") {
        for (const key of ["balance", "rewards", "activity", "profile"]) {
          void client.invalidateQueries({ queryKey: ["me", key] });
        }
        void client.invalidateQueries({ queryKey: ["me"], exact: true });
      }
    });
  }, [client, code, enabled, issuance.isFetching, issued, rewardId]);
  const redemptionStatus = result?.issued === issued ? result.status : undefined;
  const closed = redemptionStatus === "expired" || redemptionStatus === "redeemed";
  return { ...issuance, data: closed ? undefined : code, redemptionStatus };
}

// Backend: wired.
// Optimistic update: remove from favorites cache immediately; rollback on error.
export function useRemoveFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) => {
      const { error } = await apiClient.DELETE("/me/favorites/{item_id}", {
        params: { path: { item_id: itemId } }
      });
      if (error) throw error;
    },
    onMutate: async (itemId) => {
      await queryClient.cancelQueries({ queryKey: ["me", "favorites"] });
      const previous = queryClient.getQueryData<FavoritesResponse>(["me", "favorites"]);
      if (previous) {
        queryClient.setQueryData<FavoritesResponse>(["me", "favorites"], {
          ...previous,
          saved: previous.saved.filter((f) => f.id !== itemId)
        });
      }
      return { previous };
    },
    onError: (_err, _itemId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["me", "favorites"], context.previous);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["me", "favorites"] });
    }
  });
}

// Backend: wired. The member id is supplied by the caller from useCurrentMember
// (/me); this hook never invents or guesses an identity.
export function useAddFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ memberId, itemId }: { memberId: string; itemId: string }) => {
      const { data, error } = await apiClient.POST("/members/{member_id}/favorites", {
        params: { path: { member_id: memberId } },
        body: { item_id: itemId }
      });
      if (error || !data) throw error ?? new Error("Favorite could not be saved");
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me", "favorites"] });
    }
  });
}

// ---- Localized content fetch helpers ----
//
// Backend owns localized copy for menu and rewards (item names, descriptions,
// tasting notes, allergens, reward labels, etc.). The frontend MUST NOT
// translate these fields — pass the active locale to the endpoint and render
// the response verbatim. UI chrome (buttons, nav, empty states) stays on
// next-intl client-side translation.
//
// Backend uses BCP-47 ("es-CL", "en"); frontend's i18n module uses short
// codes ("es", "en"). The mapper bridges them. New locales added here must
// also be added to the backend enum in openapi.yaml.

import { DEFAULT_BACKEND_LOCALE, type BackendLocale } from "../i18n/locale";

export function useCompanionMenu(
  locale: BackendLocale = DEFAULT_BACKEND_LOCALE
) {
  return useQuery<PublicMenuView>({
    queryKey: ["me", "menu", locale],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/me/menu", {
        params: { query: { locale } }
      });
      if (error) throw error;
      return data as PublicMenuView;
    },
    staleTime: 5 * 60_000
  });
}

// Backend: wired. POST /me/receipt-claims — verifies a SumUp transaction
// server-side and (if successful and unclaimed) awards Deriva Points
// immediately. The legacy manual missing-points path is disabled server-side. Errors propagate with HTTP status attached so the
// caller can map 400/404/502/503 to inline copy; meta.silent suppresses
// the generic global toast for this granular UX.
export function useSubmitReceiptClaim() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: CreateReceiptClaimRequest): Promise<ReceiptClaimResponse> => {
      const { data, error, response } = await apiClient.POST("/me/receipt-claims", { body });
      if (error || !data) {
        throw Object.assign(
          new Error(`POST /me/receipt-claims failed: ${response.status}`),
          { status: response.status, body: error }
        );
      }
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me", "balance"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "activity"] });
      void queryClient.invalidateQueries({ queryKey: ["me", "rewards"] });
    }
  });
}

// Backend: wired. Reviews describe a visit experience and are not tied to an
// order id. The backend derives the authenticated member from Firebase auth.
export function useSubmitReview() {
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: ReviewSubmissionRequest) => {
      const { data, error } = await apiClient.POST("/me/reviews", { body });
      if (error) throw error;
      if (!isPersistedPendingReview(data)) {
        throw new Error("POST /me/reviews did not return a persisted pending review");
      }
      return data;
    }
  });
}

// =============================================================================
// Identity hooks — backend's auth_identities + user_profiles model.
//
// All mutations use meta.silent so a 409 IdentityConflict surfaces to the
// caller's onError as a typed body (via parseIdentityConflict). The global
// QueryProvider toast handler skips IdentityConflict shapes so the inline
// manual-resolution UX (Paper artboards: email_taken / phone_taken /
// last_method_cant_remove) renders without a competing toast.
// =============================================================================

// Backend: wired. Returns user_id (us_xxx), verified-contact flags, and the
// canonical linked_providers list for /estudio.
export function useIdentity() {
  return useQuery({
    queryKey: ["me", "identity"],
    queryFn: async () => {
      const { data, error } = await apiClient.GET("/me/identity");
      if (error) throw error;
      return data;
    },
    staleTime: 0,
    refetchOnWindowFocus: true
  });
}

function invalidateIdentity(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: ["me"] });
}

export function useAddEmail() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: AddEmailRequest) => {
      const { data, error } = await apiClient.POST("/me/email", { body });
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateIdentity(queryClient)
  });
}

// Backend: wired. Preflight only — backend checks uniqueness, returns 202
// { ready: true }. Firebase owns OTP delivery and verification. Frontend
// must then call linkPhone via AuthProvider to drive Firebase OTP, refresh
// the ID token (so it carries a verified phone_number claim), and POST
// /me/phone/confirm via useConfirmPhone() to actually bind the phone.
export function useAddPhone() {
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: AddPhoneRequest) => {
      const { data, error } = await apiClient.POST("/me/phone", { body });
      if (error) throw error;
      return data;
    },
  });
}

// Backend: wired. Confirms the Firebase-verified phone (token must include
// phone_number claim) and binds it to the Deriva user_profile. Returns the
// new LinkedProvider row. 403 means the token lacks a verified phone_number;
// 409 means the phone or provider subject is already taken.
export function useConfirmPhone() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async () => {
      const { data, error } = await apiClient.POST("/me/phone/confirm");
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateIdentity(queryClient)
  });
}

// Backend: wired. Records the provider linkage server-side after Firebase
// linkWithCredential succeeds on the client.
export function useLinkProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async (body: LinkProviderRequest) => {
      const { data, error } = await apiClient.POST("/me/link-provider", { body });
      if (error) throw error;
      return data;
    },
    onSuccess: () => invalidateIdentity(queryClient)
  });
}

export function useUnlinkProvider() {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { silent: true },
    mutationFn: async (provider: LinkedProvider["provider"]) => {
      const { error } = await apiClient.DELETE("/me/link-provider/{provider}", {
        params: { path: { provider } }
      });
      if (error) throw error;
    },
    onSuccess: () => invalidateIdentity(queryClient)
  });
}

// =============================================================================
// Hooks still using plain fetch. Protected backend routes receive Firebase auth
// through fetchJson; UI view-only routes remain MSW-served in dev.
// =============================================================================

// Backend: wired. ?locale picks the localized reward name + label copy on
// the response. The frontend renders those fields verbatim.
export function useMyRewards(locale: BackendLocale = DEFAULT_BACKEND_LOCALE) {
  return useQuery<{ rewards: RewardDetailed[]; total: number }>({
    queryKey: ["me", "rewards", locale],
    queryFn: () => fetchJson(`/me/rewards?locale=${locale}`),
    staleTime: 30_000,
    refetchOnWindowFocus: true
  });
}

// Backend: wired.
//
// Identity view (Studio screen) — staleTime: 0 for the same reason as
// useCurrentMember(). The profile carries member_code/backup_code, which we
// want to mirror the backend immediately when the user comes back to the tab.
export function useMemberProfile() {
  return useQuery<MemberProfileView>({
    queryKey: ["me", "profile"],
    queryFn: () => fetchJson("/me/profile"),
    staleTime: 0
  });
}

export function useActivityPreview() {
  return useQuery<{ entries: ActivityPreviewEntry[]; month_summary: string }>({
    queryKey: ["me", "activity", "preview"],
    queryFn: () => fetchJson("/me/activity/preview"),
    staleTime: 10_000
  });
}

export function useActivity() {
  return useQuery<{ entries: ActivityLedgerEntry[]; summary: string }>({
    queryKey: ["me", "activity", "ledger"],
    queryFn: () => fetchJson("/me/activity/ledger"),
    staleTime: 10_000
  });
}

export function useFavorites() {
  return useQuery<FavoritesResponse>({
    queryKey: ["me", "favorites"],
    queryFn: () => fetchJson("/me/favorites"),
    staleTime: 30_000
  });
}

// Backend: wired. §3.5 email-to-phone identity reconciliation. Called from the
// consent step after POST /members succeeds, if a campaign token is present in
// sessionStorage.
export type RedeemCampaignTokenRequest = { token: string };
export type RedeemCampaignTokenResponse = {
  matched: boolean;
  email: string;
  first_name?: string;
};

export class RedeemCampaignTokenError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "RedeemCampaignTokenError";
  }
}

export function useRedeemCampaignToken() {
  const queryClient = useQueryClient();
  return useMutation<RedeemCampaignTokenResponse, RedeemCampaignTokenError, RedeemCampaignTokenRequest>({
    meta: { silent: true },
    mutationFn: async (body) => {
      const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
      const authHeaders = await firebaseAuthHeaders();
      const res = await companionFetch(`${base}/me/redeem-campaign-token`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        throw new RedeemCampaignTokenError(
          res.status,
          `POST /me/redeem-campaign-token failed: ${res.status}`
        );
      }
      return (await res.json()) as RedeemCampaignTokenResponse;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    }
  });
}

// Re-export the typed client for code that needs raw access.
export { apiClient };
