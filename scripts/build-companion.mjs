import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { parseEnv } from "node:util";
import { existsSync, readFileSync } from "node:fs";

// Only the Firebase client fields may cross the native bundle boundary.
const env = process.env.COMPANION_PUBLIC_ENV
  ? parseEnv(readFileSync(process.env.COMPANION_PUBLIC_ENV, "utf8"))
  : process.env;
const define = {
  "process.env.NODE_ENV": '"production"',
  "process.env.NEXT_PUBLIC_COMPANION_BUNDLED": '"true"',
  "process.env.NEXT_PUBLIC_API_BASE_URL": JSON.stringify("https://deriva-companion-api-u6ribqoyeq-tl.a.run.app"),
  "process.env": "{}"
};
for (const field of ["API_KEY", "AUTH_DOMAIN", "PROJECT_ID", "APP_ID"]) {
  const key = "NEXT_PUBLIC_FIREBASE_" + field;
  if (!env[key]) throw new Error("Missing " + key);
  define["process.env." + key] = JSON.stringify(env[key]);
}
if (env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== "deriva-studio-production") {
  throw new Error("Firebase project and Companion API must match");
}
// Explicit build switches, independent of any provider registration.
for (const name of ["NEXT_PUBLIC_APPLE_SIGN_IN", "NEXT_PUBLIC_NATIVE_PUSH"]) {
  define["process.env." + name] = JSON.stringify(process.env[name] === "true" ? "true" : "false");
}
define["process.env.NEXT_PUBLIC_ANDROID_PUSH_CONFIGURED"] =
  JSON.stringify(existsSync("android/app/google-services.json") ? "true" : "false");
const outdir = "dist/companion";
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });
await build({
  entryPoints: ["native/main.tsx"],
  outdir,
  bundle: true,
  minify: true,
  jsx: "automatic",
  platform: "browser",
  target: ["safari15", "chrome100"],
  define,
  alias: {
    "@sentry/nextjs": "@sentry/react",
    "next/link": resolve("native/navigation.tsx"),
    "next/navigation": resolve("native/navigation.tsx"),
    "next/font/google": resolve("native/fonts.ts")
  },
  loader: { ".woff2": "file", ".woff": "file" },
  external: ["/brand/*"],
  logLevel: "info"
});
await cp("native/index.html", outdir + "/index.html");
await cp("public/brand", outdir + "/brand", {
  recursive: true,
  filter: (source) => !basename(source).startsWith(".") && basename(source) !== "companion-offline.html"
});
