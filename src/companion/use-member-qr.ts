"use client";

import { MutationObserver, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiClient } from "../api/hooks";
import { useAuth } from "../auth/use-auth";
import { keepMemberQrFresh, type MemberQr } from "./member-qr";

// The signed-in member's code, valid for as long as the page is open; null
// until the first one arrives. It lives in this component's state only.
export function useMemberQr(): MemberQr | null {
  const { status, user } = useAuth();
  const uid = user?.uid;
  const queryClient = useQueryClient();
  const [qr, setQr] = useState<MemberQr | null>(null);

  // Wait until Firebase has restored the session: an earlier request would go
  // out without a token. Signing out, or in as someone else, starts over.
  useEffect(() => {
    if (status !== "authenticated") return;
    return keepMemberQrFresh({
      request: (signal) => apiClient.POST("/me/member-qr-token", { signal }),
      show: setQr,
      // A mutation that only fails: it takes the error to the same handler
      // (toast or session end) as any other request in the app.
      report: (error) =>
        void new MutationObserver(queryClient, {
          mutationFn: () => Promise.reject(error),
          networkMode: "always"
        })
          .mutate()
          .catch(() => {})
    });
  }, [status, uid, queryClient]);

  return qr;
}
