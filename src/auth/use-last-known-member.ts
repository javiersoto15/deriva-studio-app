"use client";

import { useSyncExternalStore } from "react";
import { lastKnownMember } from "./last-known-member";

// The signed-in member's data from their last visit, or null. Show it only until
// the API answers, and never as if it were current. Null while React hydrates,
// so the first render matches the server's.
export function useLastKnownMember() {
  return useSyncExternalStore(lastKnownMember.subscribe, lastKnownMember.get, () => null);
}
