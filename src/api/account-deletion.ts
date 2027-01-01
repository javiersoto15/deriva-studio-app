"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchJson } from "./hooks";

type RequestState = { request: { id: string; requested_at: string } | null };
const key = ["me", "account-deletion"] as const;
const path = "/me/account-deletion";

export function useAccountDeletion() {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => fetchJson<RequestState>(path, { signal, cache: "no-store" }),
    staleTime: 0
  });
}

export function useRequestAccountDeletion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => fetchJson<RequestState>(path, { method: "POST" }),
    onSettled: () => client.invalidateQueries({ queryKey: key })
  });
}

export function useWithdrawAccountDeletion() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => fetchJson<void>(path + "/" + encodeURIComponent(id), { method: "DELETE" }),
    onSettled: () => client.invalidateQueries({ queryKey: key })
  });
}
