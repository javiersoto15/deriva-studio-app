import { CapacitorHttp, type HttpOptions, type HttpResponse } from "@capacitor/core";

// Only the installed Companion's JSON API uses native networking. Browser,
// Firebase and external asset requests keep their normal transports.
export async function nativeJSON(
  request: Request,
  api: string,
  send: (options: HttpOptions) => Promise<HttpResponse>
): Promise<Response> {
  const url = new URL(request.url);
  if (url.protocol !== "https:" || url.origin !== new URL(api).origin) {
    throw new Error("Unexpected Companion API origin");
  }
  if (request.signal.aborted) throw new DOMException("Aborted", "AbortError");
  const headers = Object.fromEntries(request.headers);
  const body = await request.text();
  const options: HttpOptions = {
    method: request.method,
    url: request.url,
    headers,
    disableRedirects: true,
    connectTimeout: 10000,
    readTimeout: 20000
  };
  if (body) {
    if (!headers["content-type"]?.startsWith("application/json")) {
      throw new Error("Companion expects a JSON body");
    }
    options.data = JSON.parse(body);
  }
  if (request.signal.aborted) throw new DOMException("Aborted", "AbortError");
  const response = await send(options);
  if (request.signal.aborted) throw new DOMException("Aborted", "AbortError");
  const empty = [204, 205, 304].includes(response.status);
  const data = typeof response.data === "string" ? response.data : JSON.stringify(response.data);
  return new Response(empty ? null : data, { status: response.status, headers: response.headers });
}

export const companionFetch: typeof fetch = (input, init) => {
  if (process.env.NEXT_PUBLIC_COMPANION_BUNDLED !== "true") return fetch(input, init);
  const request = input instanceof Request && !init ? input : new Request(input, init);
  return nativeJSON(request, process.env.NEXT_PUBLIC_API_BASE_URL!, (options) => CapacitorHttp.request(options));
};
