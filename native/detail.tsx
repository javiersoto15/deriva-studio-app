import { companionFetch } from "../src/api/companion-fetch";
import { useParams } from "react-router";
import { useQuery } from "@tanstack/react-query";
import type { ItemDetail, OriginCardView } from "../src/api/hooks";
import { useActiveBackendLocale } from "../src/i18n/use-active-locale";
import { ItemScreen } from "../src/companion/screens/ItemScreen";
import { OriginScreen } from "../src/companion/screens/OriginScreen";
import NotFound from "../app/(companion)/not-found";

export function Detail({ origin = false }: { origin?: boolean }) {
  const { id = "" } = useParams();
  const locale = useActiveBackendLocale();
  const path = origin ? "origins" : "items";
  const query = useQuery({
    queryKey: ["menu", path, id, locale],
    queryFn: async ({ signal }) => {
      const url = new URL(process.env.NEXT_PUBLIC_API_BASE_URL + "/menu/" + path + "/" + encodeURIComponent(id));
      if (!origin) url.searchParams.set("locale", locale);
      const response = await companionFetch(url, { signal });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Menu detail unavailable");
      return response.json() as Promise<ItemDetail | OriginCardView>;
    }
  });
  if (query.data === null) return <NotFound />;
  const problem = query.isPaused || query.isError
    ? { paused: query.isPaused, onRetry: () => void query.refetch() }
    : undefined;
  return origin
    ? <OriginScreen origin={query.data as OriginCardView | undefined} problem={problem} />
    : <ItemScreen itemId={id} item={query.data as ItemDetail | undefined} problem={problem} />;
}
