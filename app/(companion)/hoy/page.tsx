import { connection } from "next/server";
import { TodayScreen } from "../../../src/companion/screens/TodayScreen";
import { santiagoDay } from "../../../src/lib/santiago";

export default async function HoyPage() {
  // Cache Components requires reading dynamic data before touching `new Date()`.
  await connection();
  return <TodayScreen today={santiagoDay(new Date())} />;
}
