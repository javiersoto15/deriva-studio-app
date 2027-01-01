import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getOriginCard } from "../../../../../src/api/server";
import { OriginScreen } from "../../../../../src/companion/screens/OriginScreen";

export async function generateMetadata({
  params
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const origin = await getOriginCard(id);
  if (!origin) return { title: "Origen" };
  // The UI breaks the headline across two lines (`name_a` + `name_b`); for
  // <title> we join them with a comma + space.
  const name_a = origin.name_a?.replace(/,?\s*$/, "");
  const title = [name_a, origin.name_b].filter(Boolean).join(", ");
  return { title: title.length > 0 ? title : "Origen" };
}

export default async function OriginCardPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getOriginCard(id);
  if (!data) notFound();

  return <OriginScreen origin={data} />;
}
