"use client";

import { useMutation, useQuery } from "@tanstack/react-query";

import { isStoredOrderFeedback, loadEligibleOrders, type EligibleOrdersPage, type OrderFeedback, type OrderFeedbackBody } from "../companion/order-feedback";
import { fetchJson } from "./hooks";

// Backend: wired. The member's own approved purchases that have no feedback yet.
// No retry and no refetch on focus: the list sits above a form the member is
// filling in, so it must not change or stall under them.
export function useEligibleOrders(wanted?: string) {
  return useQuery({
    queryKey: ["me", "orders", "feedback-eligible", wanted ?? ""],
    // The form says it inline, with a retry; a toast on top would repeat it.
    meta: { silent: true },
    queryFn: () => loadEligibleOrders((path) => fetchJson<EligibleOrdersPage>(path), wanted),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false
  });
}

// Backend: wired. Resolves only with feedback the server stored for this purchase.
export function useSendOrderFeedback() {
  return useMutation({
    meta: { silent: true },
    mutationFn: async ({ orderId, body }: { orderId: string; body: OrderFeedbackBody }): Promise<OrderFeedback> => {
      const path = `/me/orders/${encodeURIComponent(orderId)}/feedback`;
      const data = await fetchJson<unknown>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!isStoredOrderFeedback(data, orderId)) throw new Error(`POST ${path} did not return stored feedback`);
      return data.feedback;
    }
  });
}
