/**
 * The /_next/static files a page loads, read from its tags and its Link
 * (font preload) header. Inline script text is not scanned: the RSC payload is
 * split across <script> tags mid-filename. The noModule polyfill is left out
 * because browsers with service workers never load it.
 */
export function staticAssetUrls(html: string, linkHeader: string | null): string[] {
  const tags = html.match(/<(?:script|link)\b[^>]*>/gi) ?? [];
  const urls = tags
    .filter((tag) => !/\snomodule\b/i.test(tag))
    .map((tag) => tag.match(/\s(?:src|href)="(\/_next\/static\/[^"]+)"/)?.[1]);
  const preloads = [...(linkHeader ?? "").matchAll(/<(\/_next\/static\/[^>]+)>/g)].map((m) => m[1]);
  return [...new Set([...urls, ...preloads])].filter((url): url is string => Boolean(url));
}
