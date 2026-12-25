// Pages that carry no personal data in their HTML: the member's own data comes
// from localStorage and the API. They can be answered from the copy the worker
// already keeps in "html-documents", while the network refreshes that copy.
//
// A copy is a page of one deploy and needs that deploy's files. It is used only
// while every file it names is still cached, so it can never open broken.
const PAGES = ["/inicio", "/hoy", "/codigo", "/cartera"];
export const DOCUMENTS_CACHE = "html-documents";
// Also the longest a member can keep opening an older deploy: each open refreshes
// the copy for a later one, usually the next.
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;

type Strategy = { handle: (options: { request: Request; event: ExtendableEvent }) => Promise<Response> };

export function isMemberPageRequest(url: URL, request: Request): boolean {
  // Chromium asks the network on reload. WebKit does not say it is a reload, so
  // there the page may come from the copy, which is refreshed as usual.
  const isReload = ["reload", "no-cache", "no-store"].includes(request.cache);
  return request.destination === "document" && !isReload && !url.search && PAGES.includes(url.pathname);
}

const filesOf = (html: string) => [...new Set(html.match(/\/_next\/static\/[^"'\\\s<>)]+/g) ?? [])];

const santiagoDay = (time: number) =>
  new Date(time).toLocaleDateString("en-CA", { timeZone: "America/Santiago" });

async function usableCopy(request: Request): Promise<Response | undefined> {
  const copy = await (await caches.open(DOCUMENTS_CACHE)).match(request);
  if (!copy || copy.status !== 200 || copy.redirected) return undefined;
  const savedAt = Date.parse(copy.headers.get("date") ?? "");
  const age = Date.now() - savedAt;
  if (!(age >= 0 && age < MAX_AGE_MS)) return undefined;
  // The server writes today's date into /hoy, so yesterday's copy is wrong.
  const isDated = new URL(request.url).pathname === "/hoy";
  if (isDated && santiagoDay(savedAt) !== santiagoDay(Date.now())) return undefined;
  const files = filesOf(await copy.clone().text());
  const cached = await Promise.all(files.map((file) => caches.match(file)));
  return files.length > 0 && cached.every((file) => file?.ok) ? copy : undefined;
}

// `load` fetches a file through the worker's own routes, which cache it.
export async function answerMemberPage(
  request: Request,
  event: ExtendableEvent,
  documents: Strategy,
  load: (file: Request, event: ExtendableEvent) => Promise<Response> | undefined
): Promise<Response> {
  const copy = await usableCopy(request).catch(() => undefined);
  // The browser requests a page early, while the worker starts, and Serwist takes
  // that response from the navigation event. Safari drops it once the page has
  // been answered, and it is never the answer for a file. So work that goes on
  // after the answer gets an event without it.
  const background = { waitUntil: (work: Promise<unknown>) => event.waitUntil(work) } as ExtendableEvent;
  const fresh = documents.handle({ request, event: copy ? background : event });
  // After a deploy the new page names new files. Get them now, so its copy is
  // complete the next time the page opens.
  const html = fresh.then((response) => response.clone().text());
  event.waitUntil(
    html
      .then(async (text) => {
        for (const file of filesOf(text)) if (!(await caches.match(file))) await load(new Request(file), background);
      })
      .catch(() => undefined)
  );
  return copy ?? fresh;
}
