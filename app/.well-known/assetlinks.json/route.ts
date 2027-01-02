import { androidAssociation } from "../../../src/lib/companion-links";

export function GET(request: Request) {
  if ((request.headers.get("host") ?? new URL(request.url).hostname).split(":")[0].toLowerCase() !== "app.derivastudio.cl") return new Response(null, { status: 404 });
  return Response.json(androidAssociation(process.env.COMPANION_ANDROID_CERT_SHA256));
}
