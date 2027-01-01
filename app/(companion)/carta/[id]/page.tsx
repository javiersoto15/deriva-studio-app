import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getMenuItem } from "../../../../src/api/server";
import { getActiveBackendLocale } from "../../../../src/i18n/server";
import { ItemScreen } from "../../../../src/companion/screens/ItemScreen";

// Item detail.
//
// Locale: the localized item copy (name/description/spec/allergens/barista
// note) comes from the backend via ?locale. getActiveBackendLocale() reads the
// NEXT_LOCALE cookie, so the body fetch lives inside a <Suspense> boundary
// (cacheComponents requires cookie reads to be wrapped).

export async function generateMetadata({
  params
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const locale = await getActiveBackendLocale();
  const item = await getMenuItem(id, locale);
  return { title: item?.name ?? "Carta" };
}

export default async function ItemDetailPage({
  params
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense fallback={<ItemScreen itemId={id} item={undefined} />}>
      <LoadedItem id={id} />
    </Suspense>
  );
}

// Reads the locale cookie, so it sits behind <Suspense>.
async function LoadedItem({ id }: { id: string }) {
  const item = await getMenuItem(id, await getActiveBackendLocale());
  if (!item) notFound();
  return <ItemScreen itemId={id} item={item} />;
}
