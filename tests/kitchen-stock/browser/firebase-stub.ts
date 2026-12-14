// Browser verification only: replaces Firebase sign-in with the LOCAL backend's
// static dev token. Role chosen by ?as=staff|manager|owner (staff is re-roled to
// kitchen_stock in the isolated test database). Never used in the app build.
const q = new URLSearchParams(location.search).get("as");
const role = q === "staff" || q === "owner" ? q : "manager";
const user = { uid: `local-${role}`, email: `${role}@deriva.test`, getIdToken: async () => `dev-${role}-token` };
export function getFirebaseAuth() {
  return { currentUser: user } as never;
}
