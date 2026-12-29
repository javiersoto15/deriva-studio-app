import "server-only";

import { fetchBackend, safeErrorMessage } from "../server/backend-fetch";
import { resolveBackendBaseUrl } from "../server/backend-url";
import { staffBearerToken } from "../server/staff-token";
import type { components } from "./schema";

// Typed client for the protected staff campaign-reward endpoints.
//
// BACKEND CONTRACT (13_companion_backend/docs/openapi.yaml):
//   GET  /staff/campaign-rewards/{code}          → CampaignReward (200)
//   POST /staff/campaign-rewards/{code}/redeem    → CampaignReward (200)
//   401/403 → not authorized ; 404 → not found ; 409 → already redeemed ;
//   410 → expired. Auth: Bearer (Firebase staff/manager/owner). We attach a
//   server-held token (never the browser's). Never throws on transport.

export type CampaignReward = components["schemas"]["CampaignReward"];

export type RewardLookupResult =
  | { ok: true; reward: CampaignReward }
  | { ok: false; kind: "not_found"; status: number }
  | { ok: false; kind: "unauthorized"; status: number }
  | { ok: false; kind: "unconfigured" }
  | { ok: false; kind: "server"; status: number; message?: string }
  | { ok: false; kind: "network"; message?: string };

export type RewardRedeemResult =
  | { ok: true; reward: CampaignReward }
  | { ok: false; kind: "already_redeemed"; status: number } // 409
  | { ok: false; kind: "expired"; status: number } // 410
  | { ok: false; kind: "not_found"; status: number }
  | { ok: false; kind: "unauthorized"; status: number }
  | { ok: false; kind: "unconfigured" }
  | { ok: false; kind: "server"; status: number; message?: string }
  | { ok: false; kind: "network"; message?: string };

function authHeaders(): Record<string, string> | null {
  const token = staffBearerToken();
  if (!token) return null;
  return { Authorization: `Bearer ${token}`, Accept: "application/json" };
}

/** Sends the request and reads a 2xx body; other statuses are left to the caller. */
async function requestReward(
  path: string,
  init: RequestInit
): Promise<
  | { settled: true; result: Extract<RewardLookupResult, { ok: true } | { kind: "network" | "server" }> }
  | { settled: false; res: Response }
> {
  let res: Response;
  try {
    res = await fetchBackend(`${resolveBackendBaseUrl()}/staff/campaign-rewards/${path}`, init);
  } catch (error) {
    return {
      settled: true,
      result: { ok: false, kind: "network", message: error instanceof Error ? error.message : "network error" }
    };
  }
  if (!res.ok) return { settled: false, res };
  try {
    return { settled: true, result: { ok: true, reward: (await res.json()) as CampaignReward } };
  } catch {
    return { settled: true, result: { ok: false, kind: "server", status: res.status } };
  }
}

export async function validateReward(code: string): Promise<RewardLookupResult> {
  const headers = authHeaders();
  if (!headers) return { ok: false, kind: "unconfigured" };

  const response = await requestReward(encodeURIComponent(code), { method: "GET", headers });
  if (response.settled) return response.result;
  const { res } = response;
  if (res.status === 401 || res.status === 403) return { ok: false, kind: "unauthorized", status: res.status };
  if (res.status === 404) return { ok: false, kind: "not_found", status: res.status };
  return { ok: false, kind: "server", status: res.status, message: await safeErrorMessage(res) };
}

export async function redeemReward(code: string, notes?: string): Promise<RewardRedeemResult> {
  const headers = authHeaders();
  if (!headers) return { ok: false, kind: "unconfigured" };

  const response = await requestReward(`${encodeURIComponent(code)}/redeem`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(notes ? { notes } : {})
  });
  if (response.settled) return response.result;
  const { res } = response;
  switch (res.status) {
    case 401:
    case 403:
      return { ok: false, kind: "unauthorized", status: res.status };
    case 404:
      return { ok: false, kind: "not_found", status: res.status };
    case 409:
      return { ok: false, kind: "already_redeemed", status: res.status };
    case 410:
      return { ok: false, kind: "expired", status: res.status };
    default:
      return { ok: false, kind: "server", status: res.status, message: await safeErrorMessage(res) };
  }
}
