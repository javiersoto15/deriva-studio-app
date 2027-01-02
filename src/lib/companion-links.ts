export const appOrigin = "https://app.derivastudio.cl";
export const appId = "cl.derivastudio.companion";
export const linkPaths = ["/inicio", "/ingresar", "/verificar-email", "/hoy", "/carta", "/cartera",
  "/cartera/como-funciona", "/codigo", "/estudio", "/favoritos", "/feedback", "/actividad", "/sumar-visita"];
export const linkTrees = ["/carta/", "/feedback/", "/canjear/"];
const identifier = /^[A-Za-z0-9_-]{1,128}$/;

export function feedbackPath(id: string | null) {
  return id && identifier.test(id) ? "/feedback?order=" + encodeURIComponent(id) : "/feedback";
}

// Only route into known member views. Never forward arbitrary redirects,
// fragments or additional parameters from an external URL.
export function companionPath(raw: string): string | null {
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  if (url.origin !== appOrigin || url.username || url.password || url.protocol !== "https:") return null;
  const path = url.pathname;
  if (path === "/verificar-email") {
    const query = new URLSearchParams();
    for (const field of ["mode", "oobCode", "apiKey", "lang", "tenantId"]) {
      const values = url.searchParams.getAll(field);
      if (values.length > 1) return null;
      if (values.length) query.set(field, values[0]);
    }
    if (!["verifyEmail", "signIn"].includes(query.get("mode") ?? "") || !query.get("oobCode")) return null;
    return path + "?" + query;
  }
  if (path === "/actividad" && url.searchParams.getAll("ver").length === 1 && url.searchParams.get("ver") === "boletas") {
    return "/actividad?ver=boletas";
  }
  if (path === "/feedback") return feedbackPath(url.searchParams.get("order"));
  if (path.startsWith("/feedback/")) return feedbackPath(path.slice(10));
  if (linkPaths.includes(path)) return path;
  if (/^\/(?:carta\/(?:origen\/)?|canjear\/)[A-Za-z0-9_-]{1,128}$/.test(path)) return path;
  return null;
}

export function androidAssociation(fingerprints: string | undefined) {
  const certs = fingerprints?.split(",").map(cert => cert.trim().toUpperCase()) ?? [];
  if (!certs.length || !certs.every(cert => /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(cert))) return [];
  return [{
    relation: ["delegate_permission/common.handle_all_urls"],
    target: { namespace: "android_app", package_name: appId, sha256_cert_fingerprints: certs }
  }];
}
