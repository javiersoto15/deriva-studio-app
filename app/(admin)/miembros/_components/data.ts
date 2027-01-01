import { useCallback, useEffect, useState } from "react";
import { getFirebaseAuth } from "../../../../src/auth/firebase";

export const LOCALES = ["es-CL", "en", "pt-BR"] as const;
export type Locale = (typeof LOCALES)[number];
export type RewardCopy = { name: string; available_label: string; locked_label_template: string; expiry_label: string };
export type AdminReward = {
  id: string;
  name: string;
  points_cost: number;
  reward_type: "item";
  item_quantity: number;
  eligible_section?: string;
  eligible_item_ids?: string[];
  active: boolean;
  translations?: Partial<Record<Locale, Partial<RewardCopy>>>;
};
export type ClaimState = "pending" | "approved" | "rejected";
export type AdminClaim = {
  id: string;
  state: ClaimState;
  purchase_at: string;
  amount_clp: number;
  created_at: string;
  reviewed_at?: string;
};
export type DeletionRequest = { id: string; member_id: string; requested_at: string };
export type Page<T> = { items: T[]; total: number; limit: number; offset: number };
export type Analytics = {
  members: number;
  claims: Record<ClaimState, number>;
  points: { earned: number; redeemed: number; reversed: number };
  redemptions: { total: number; paid: number; zero_cost: number };
  refund_flags: { review_required: number; flagged_points: number };
};

/** status 0 means the request never reached the server. */
export class AdminError extends Error {
  constructor(readonly status: number) {
    super(`Admin request failed: ${status}`);
  }
}

// Separate from the member client on purpose: that one signs the person out
// to the member app on 401, which is wrong for someone working in admin.
export async function adminFetch<T>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  const token = await getFirebaseAuth().currentUser?.getIdToken();
  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: init.method ?? "GET",
      cache: "no-store",
      signal: init.signal,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init.body === undefined ? {} : { "Content-Type": "application/json" })
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body)
    });
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new AdminError(0);
  }
  if (!response.ok) throw new AdminError(response.status);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export type Loaded<T> = { data: T | undefined; status: number | null; loading: boolean; reload: () => void };

/** Keeps the last data on screen while the next page or a refresh loads. */
export function useAdmin<T>(path: string): Loaded<T> {
  const [data, setData] = useState<T>();
  const [status, setStatus] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    adminFetch<T>(path, { signal: controller.signal })
      .then((next) => {
        setData(next);
        setStatus(null);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setStatus(error instanceof AdminError ? error.status : 0);
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, attempt]);
  return { data, status, loading, reload: useCallback(() => setAttempt((value) => value + 1), []) };
}

export const number = (value: number) => value.toLocaleString("es-CL");
export const money = (value: number) => `$${number(value)}`;
const dateTime = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false
});
export const when = (value: string) => dateTime.format(new Date(value));
