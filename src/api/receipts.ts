"use client";

import { useInfiniteQuery } from "@tanstack/react-query";

import { nextReceiptsOffset, receiptsPath, type ReceiptsPage } from "../companion/receipts";
import { fetchJson } from "./hooks";

// Receipts are private: nothing is written to the HTTP cache, and the list
// leaves memory with the screen. Coming back reads it again, so a purchase that
// was just rated no longer offers to be rated.
export function useReceipts() {
  return useInfiniteQuery({
    queryKey: ["me", "receipts"],
    // The screen says it inline, with a retry.
    meta: { silent: true },
    queryFn: ({ pageParam }) => fetchJson<ReceiptsPage>(receiptsPath(pageParam), { cache: "no-store" }),
    initialPageParam: 0,
    getNextPageParam: nextReceiptsOffset,
    staleTime: 0,
    gcTime: 0
  });
}
