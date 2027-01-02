import { appId, linkPaths, linkTrees } from "../../../src/lib/companion-links";

export function GET(request: Request) {
  if ((request.headers.get("host") ?? new URL(request.url).hostname).split(":")[0].toLowerCase() !== "app.derivastudio.cl") return new Response(null, { status: 404 });
  return Response.json({ applinks: { apps: [], details: [{
    appID: "7XGTNY336J." + appId, paths: [...linkPaths, ...linkTrees.map(path => path + "*")]
  }] } });
}
