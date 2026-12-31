import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isStaffUnlocked } from "../../../src/server/staff-match-up";
import { StaffUnlock } from "../match-up/_components/StaffUnlock";
import { Bar } from "./_components/Bar";
import { RewardValidator } from "./_components/RewardValidator";
import "./redemptions.css";

// Staff-only tool — never index it.
export const metadata: Metadata = {
  title: "Canje de recompensas · Barra",
  robots: { index: false, follow: false }
};

export default function RedemptionsPage() {
  return (
    <div className="redeem-shell">
      {/* The cookie read (isStaffUnlocked) is uncached dynamic data; under
          Cache Components it must live inside a Suspense boundary so the rest
          of the route can prerender. */}
      <Suspense fallback={<Bar />}>
        <Gate />
      </Suspense>
    </div>
  );
}

async function Gate() {
  const unlocked = await isStaffUnlocked();
  return (
    <>
      <Bar unlocked={unlocked} />
      <main className="redeem-body">
        {unlocked ? (
          <>
            <p className="redeem__switch">
              <Link href="/redemptions/wallet">Canjes de miembros</Link>
            </p>
            <RewardValidator initialState={{ status: "idle" }} />
          </>
        ) : (
          <StaffUnlock />
        )}
      </main>
    </>
  );
}
