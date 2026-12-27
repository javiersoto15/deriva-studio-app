// API routes with no authentication: they never wait for Firebase and never
// carry a member's token. Everything else is treated as private.
export function isPublicApiPath(path: string): boolean {
  return /^\/(menu|public)(\/|\?|$)/.test(path);
}
