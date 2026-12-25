"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAuth } from "../../../../src/auth/use-auth";
import { useLastKnownMember } from "../../../../src/auth/use-last-known-member";

// Phase 2B.3 — Client island for /inicio.
// The splash UI is fully server-rendered; this component hydrates only to
// observe the auth state and push the user into /carta if they're already
// signed in. It renders nothing.
export function RedirectIfAuthed() {
  const { status } = useAuth();
  const router = useRouter();
  // The installed app opens here. Someone who was signed in last time does not
  // wait for Firebase; if the session is gone, RequireAuth brings them back.
  const returning = useLastKnownMember() !== null;

  useEffect(() => {
    if (status === "authenticated" || returning) {
      router.replace("/hoy");
    }
  }, [status, returning, router]);

  return null;
}
