// Browser verification only: replaces Firebase sign-in with the LOCAL backend's
// static token so the real BFF and real local backend are exercised without
// any production account. Token is chosen by ?as=manager|owner.
const role = new URLSearchParams(location.search).get("as") === "owner" ? "owner" : "manager";
const user = { uid: `local-${role}`, email: `${role}@deriva.test`, getIdToken: async () => `dev-${role}-token` };
export function getFirebaseAuth() {
  return { currentUser: user } as never;
}
