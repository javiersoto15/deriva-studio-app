import type { components } from "../api/schema";

type Token = components["schemas"]["RewardRedemptionTokenResponse"];

export function activeRedemption(data: Token | undefined, now: number, baseUrl: string) {
  if (!data?.token?.trim() || !/^[A-Z0-9]{4}$/i.test(data.short_code)) return null;
  const remaining = Date.parse(data.expires_at) - now;
  if (!(remaining > 0)) return null;
  const url = new URL("/redemptions/wallet", baseUrl);
  url.searchParams.set("token", data.token);
  url.searchParams.set("short_code", data.short_code);
  return { url: url.toString(), code: data.short_code, seconds: Math.ceil(remaining / 1000) };
}
