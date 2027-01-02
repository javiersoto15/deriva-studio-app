import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { OAuthProvider } from "firebase/auth";

// Only expose this method in builds whose provider has been configured.
export function appleAvailable() {
  return process.env.NEXT_PUBLIC_APPLE_SIGN_IN === "true" &&
    (!Capacitor.isNativePlatform() || Capacitor.getPlatform() === "ios");
}

export async function nativeAppleCredential() {
  if (!appleAvailable() || Capacitor.getPlatform() !== "ios") throw new Error("Apple unavailable");
  const { credential } = await FirebaseAuthentication.signInWithApple({ skipNativeAuth: true });
  if (!credential?.idToken || !credential.nonce) throw new Error("Missing Apple credential");
  return new OAuthProvider("apple.com").credential({
    idToken: credential.idToken, rawNonce: credential.nonce
  });
}
