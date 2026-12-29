import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isStaffUnlocked } from "../../../../src/server/staff-match-up";
import { StaffUnlock } from "../../match-up/_components/StaffUnlock";
import { Bar } from "../_components/Bar";
import { WalletRewardRedeemer } from "./_components/WalletRewardRedeemer";
import "../redemptions.css";

export const metadata: Metadata = {
  title: "Canje de miembros · Barra",
  robots: { index: false, follow: false }
};

export default function WalletRedemptionsPage({
  searchParams
}: {
  searchParams: Promise<{ token?: string; short_code?: string; code?: string }>;
}) {
  return (
    <div className="redeem-shell">
      <Suspense fallback={<Bar label="Barra · Miembros" />}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Gate({
  searchParams
}: {
  searchParams: Promise<{ token?: string; short_code?: string; code?: string }>;
}) {
  const params = await searchParams;
  const unlocked = await isStaffUnlocked();
  return (
    <>
      <Bar label="Barra · Miembros" unlocked={unlocked} />
      <main className="redeem-body">
        {unlocked ? (
          <>
            <p className="redeem__switch">
              <Link href="/redemptions">Canjes de campana</Link>
            </p>
            <WalletRewardRedeemer
              initialToken={params.token ?? ""}
              initialShortCode={params.short_code ?? params.code ?? ""}
            />
          </>
        ) : (
          <StaffUnlock />
        )}
      </main>
    </>
  );
}
