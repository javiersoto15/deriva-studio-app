import { createRequire } from "node:module";
import { resolve } from "node:path";

// Node resolves firebase/auth to a server build. Swap in the browser build, so
// tests exercise the Firebase code that members run. Call before importing src/.
export function useBrowserSdk() {
  const require = createRequire(resolve("tests/auth/browser-sdk.ts"));
  const sdk = require(resolve("node_modules/@firebase/auth/dist/browser-cjs/index.js"));
  require("firebase/auth");
  require.cache[require.resolve("firebase/auth")]!.exports = sdk;
  return sdk;
}
