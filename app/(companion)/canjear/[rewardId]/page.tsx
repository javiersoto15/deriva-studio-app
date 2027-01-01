"use client";

import { useTranslations } from "next-intl";
import { activeRedemption } from "../../../../src/companion/redemption";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useMyRewards, useRedemptionToken } from "../../../../src/api/hooks";
import { formatShortCode } from "../../../../src/lib/shortCode";
import { colors } from "../../../../src/design/tokens";
import { Eyebrow } from "../../../../src/ui/Eyebrow";
import { RewardQrCard } from "../../../../src/ui/RewardQrCard";
import { useActiveBackendLocale } from "../../../../src/i18n/use-active-locale";

// Canjear / Reward Redemption — matches Paper artboard 1CO-0. Fullscreen
// espresso ground, no TabBar. Staff scans QR or types short code; latch
// consumes the 60s redemption token. Single green moment is the timer arc.
export default function CanjearPage() {
  const router = useRouter();
  const params = useParams<{ rewardId: string }>();
  const rewardId = params?.rewardId ?? "";
  const locale = useActiveBackendLocale();
  const { data: rewards, isError: rewardsFailed, isPaused: rewardsPaused, refetch: retryRewards } = useMyRewards(locale);
  const reward = rewards?.rewards.find((r) => r.id === rewardId);

  const tokenQuery = useRedemptionToken(rewardId, Boolean(reward?.available));
  const t = useTranslations("redemption");
  const data = tokenQuery.data;
  const [, refreshTime] = useState(0);
  useEffect(() => {
    if (!data) return;
    const expiry = Date.parse(data.expires_at);
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      refreshTime((n) => n + 1);
      const remaining = expiry - Date.now();
      if (remaining > 0) timer = window.setTimeout(tick, Math.min(1000, remaining));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [data]);
  const active = activeRedemption(
    reward?.available && !rewardsFailed && tokenQuery.isSuccess && tokenQuery.fetchStatus === "idle" ? data : undefined,
    Date.now(),
    process.env.NEXT_PUBLIC_REDEMPTIONS_BASE_URL ?? "https://admin.derivastudio.cl"
  );

  // Redirect to /cartera if the reward is unknown or not affordable. The
  // backend is authoritative, but the client should not mint a token for a
  // locked reward reached by a pasted URL.
  useEffect(() => {
    if (tokenQuery.redemptionStatus === "redeemed" || (rewards && (!reward || !reward.available))) {
      router.replace("/cartera");
    }
  }, [rewards, reward, router, tokenQuery.redemptionStatus]);

  // Derive caption from the cartera expiry label: reverse the two segments
  // and lowercase. "VENCE 25 JUN · DE BIENVENIDA" → "de bienvenida · vence 25 jun"
  const caption = useMemo(() => {
    if (!reward) return "";
    const parts = reward.expiry_label.split(" · ");
    return parts.reverse().join(" · ").toLowerCase();
  }, [reward]);

  // Split the name onto two lines roughly at the midpoint word boundary, to
  // match the editorial break on the artboard ("Cortado / de la casa").
  const [titleA, titleB] = useMemo(() => splitName(reward?.name ?? ""), [reward]);

  if (tokenQuery.redemptionStatus === "redeemed") return null;

  return (
    <main
      style={{
        flex: 1,
        backgroundColor: colors.brown900,
        color: colors.beige100,
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column"
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "40px 28px 24px"
        }}
      >
        <Eyebrow tone="dark">{t("show")}</Eyebrow>
        <span
          style={{
            fontFamily: "var(--font-mono), monospace",
            fontSize: 11,
            letterSpacing: "0.08em",
            color: colors.beige300
          }}
        >
          {active ? formatShortCode(active.code) : null}
        </span>
      </div>

      <div style={{ padding: "0 28px 28px", display: "flex", flexDirection: "column", gap: 12 }}>
        <h1
          style={{
            margin: 0,
            fontFamily: "var(--font-display), serif",
            fontStyle: "italic",
            fontWeight: 300,
            fontSize: 40,
            lineHeight: "44px",
            letterSpacing: "-0.01em",
            color: colors.beige100
          }}
        >
          {titleA}
          {titleB ? (
            <>
              <br />
              {titleB}
            </>
          ) : null}
        </h1>
        <span
          style={{
            fontFamily: "var(--font-mono), monospace",
            fontSize: 12,
            letterSpacing: "0.06em",
            color: colors.beige300
          }}
        >
          {caption}
        </span>
      </div>

      <div
        style={{
          position: "relative",
          padding: "0 28px 32px",
          display: "flex"
        }}
      >
        {active ? (
          <>
            <RewardQrCard value={active.url} />
            <CountdownPod secondsLeft={active.seconds} />
          </>
        ) : (
          <span role="status">
            {tokenQuery.isPaused || tokenQuery.isError || rewardsFailed || rewardsPaused
              ? t("failed")
              : tokenQuery.isFetching || tokenQuery.isPending ? t("loading") : t("expired")}
          </span>
        )}
      </div>

      <div
        style={{
          padding: "16px 28px 24px",
          display: "flex",
          flexDirection: "column",
          gap: 12,
          borderTop: `1px solid ${colors.hairlineOnDark}`
        }}
      >
        <Eyebrow tone="dark">{reward?.eligibility_label}</Eyebrow>
        <span
          style={{
            fontFamily: "var(--font-mono), monospace",
            fontSize: 11,
            lineHeight: "17px",
            letterSpacing: "0.06em",
            color: colors.beige300
          }}
        >
          {reward && t("cost", { points: reward.points_cost })}
        </span>
        <span
          style={{
            fontFamily: "var(--font-mono), monospace",
            fontSize: 11,
            letterSpacing: "0.06em",
            color: colors.beige300
          }}
        >
          {reward && t("quantity", { count: reward.item_quantity })}
        </span>
      </div>

      <div
        style={{
          marginTop: "auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "22px 28px 28px",
          borderTop: `1px solid ${colors.hairlineOnDark}`
        }}
      >
        <Link
          href="/cartera"
          style={{
            fontFamily: "var(--font-tracked), 'Poppins', sans-serif",
            fontWeight: 600,
            fontSize: 11,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: colors.beige100,
            textDecoration: "none"
          }}
        >
          ← {t("back")}
        </Link>
        <button
          type="button"
          onClick={() => { if (rewardsFailed) void retryRewards(); else void tokenQuery.refetch(); }}
          disabled={tokenQuery.isFetching || (!rewardsFailed && !reward?.available)}
          style={{
            background: "transparent",
            border: "none",
            cursor: tokenQuery.isFetching ? "wait" : rewardsFailed || reward?.available ? "pointer" : "not-allowed",
            padding: 0,
            fontFamily: "var(--font-tracked), 'Poppins', sans-serif",
            fontWeight: 600,
            fontSize: 11,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: colors.beige300
          }}
        >
          {t("refresh")}
        </button>
      </div>
    </main>
  );
}

// Split a reward name at the midpoint word boundary so the hero breaks across
// two italic lines, matching the editorial layout on artboard 1CO-0.
function splitName(name: string): [string, string] {
  const words = name.split(/\s+/);
  if (words.length <= 1) return [name, ""];
  const mid = Math.ceil(words.length / 2);
  return [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
}

// CountdownPod — overlaps the QR card's right edge per Recipe Rule 4 (editorial
// asymmetry). The arc is the single allowed green moment on this screen (Rule 5).
// Counter ticks down from 60 to 0; arc stays static at 270° (fewer moving parts,
// gentler on prefers-reduced-motion).
function CountdownPod({ secondsLeft }: { secondsLeft: number }) {
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  // 80×80 ring matching Paper artboard 1CO-0. Center (40, 40), r = 36, stroke 2,
  // round-capped. Cream-tinted track underneath, single green 270° arc on top.
  // Arc length: 0.75 * 2πr = 0.75 * 226.19 ≈ 169.65 (dashoffset 56.55 = 0.25 * c).
  const r = 36;
  const c = 2 * Math.PI * r; // 226.19
  const dashOffset = 0.25 * c;

  return (
    <div
      role="timer"
      aria-label={`${mm}:${ss}`}
      style={{
        position: "absolute",
        right: 16,
        top: 230,
        width: 80,
        height: 80,
        flexShrink: 0
      }}
    >
      <svg
        viewBox="0 0 80 80"
        width={80}
        height={80}
        aria-hidden
        style={{ display: "block", position: "absolute", inset: 0 }}
      >
        {/* Background track — cream at 12% on espresso ground */}
        <circle
          cx={40}
          cy={40}
          r={r}
          fill="none"
          stroke="rgba(244,237,230,0.12)"
          strokeWidth={2}
        />
        {/* Static 270° arc — single green moment */}
        <circle
          cx={40}
          cy={40}
          r={r}
          fill="none"
          stroke={colors.green}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
          transform="rotate(-90 40 40)"
        />
      </svg>
      <span
        aria-hidden
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--font-mono), monospace",
          fontSize: 16,
          fontWeight: 500,
          letterSpacing: "0.04em",
          color: colors.beige100
        }}
      >
        {mm}:{ss}
      </span>
    </div>
  );
}
