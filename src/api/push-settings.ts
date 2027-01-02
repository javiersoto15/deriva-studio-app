"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/provider";
import { changePush, PermissionDenied, preferences, pushSupported, registeredHere } from "./push-device";

export function usePushSettings() {
  const { user } = useAuth();
  const client = useQueryClient();
  const key = ["me", "push", user?.uid] as const;
  const supported = pushSupported();
  const settings = useQuery({
    queryKey: key, enabled: Boolean(user && supported), meta: { silent: true },
    queryFn: async () => {
      const prefs = await preferences(user!);
      return { available: prefs.available, enabled: prefs.enabled && registeredHere(user!.uid) };
    }
  });
  const mutation = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!user || !settings.data?.available) throw new Error("Push unavailable");
      await changePush(user, enabled);
    },
    meta: { silent: true },
    onSettled: () => client.invalidateQueries({ queryKey: key })
  });
  const error = settings.isError || mutation.isError;
  return {
    available: supported && Boolean(settings.data?.available),
    enabled: Boolean(settings.data?.enabled), pending: settings.isFetching || mutation.isPending,
    error, reason: mutation.error instanceof PermissionDenied ? "denied" as const : error ? "failed" as const : null,
    setEnabled: mutation.mutate
  };
}
