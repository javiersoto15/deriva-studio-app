// Browser verification only: replaces Firebase sign-in with the LOCAL backend's
// static dev token. Role chosen by ?as=manager|staff. Never used in the app build.
const role = new URLSearchParams(location.search).get("as") === "staff" ? "staff" : "manager";
const user = { uid: `local-${role}`, email: `${role}@deriva.test`, getIdToken: async () => `dev-${role}-token` };
export function getFirebaseAuth() {
  return { currentUser: user } as never;
}
