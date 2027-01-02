"use client";

import { useQueryClient } from "@tanstack/react-query";
import { releasePush, syncPush } from "../api/push-device";

import {
  type AuthError,
  type ConfirmationResult,
  type UserCredential,
  type User,
  GoogleAuthProvider,
  OAuthProvider,
  PhoneAuthProvider,
  RecaptchaVerifier,
  applyActionCode as fbApplyActionCode,
  isSignInWithEmailLink,
  linkWithCredential,
  linkWithPhoneNumber,
  linkWithPopup,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithCredential,
  signInWithEmailLink as fbSignInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as fbSignOut,
  unlink as fbUnlink
} from "firebase/auth";
import { appleAvailable, nativeAppleCredential } from "./apple";
import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { getFirebaseAuth } from "./firebase";

export type AuthStatus = "loading" | "authenticated" | "anonymous";

// Providers the frontend can sign in with or link to an existing account.
// Strings match Firebase provider ids exactly, which is also what backend
// `LinkProviderRequest.provider` expects (the openapi enum mirrors them).
export type SsoProvider = "google.com" | "apple.com";

// Result of a Firebase link/sign-in that yields credential metadata the
// backend needs to record in auth_identities. The subject is the user-visible
// provider subject (google sub, apple sub, email address, normalized phone)
// — never the Firebase UID.
export type ProviderCredentialMeta = {
  provider: "phone" | "email-link" | "password" | "google.com" | "apple.com";
  credential_subject: string;
  credential_verified: boolean;
  claims: Record<string, unknown>;
};

export type AuthResult =
  | { ok: true }
  | { ok: false; code: string; message: string };

export type AuthResultWith<T> =
  | ({ ok: true } & T)
  | { ok: false; code: string; message: string };

type AuthContextValue = {
  user: User | null;
  status: AuthStatus;
  signInWithPhone: (phone: string) => Promise<AuthResult>;
  verifyOtp: (code: string) => Promise<AuthResult>;
  // SSO sign-in via popup. For fresh sign-ins the backend mints the
  // auth_identity on first /me/POST.
  signInWithGoogle: () => Promise<AuthResult>;
  signInWithApple: () => Promise<AuthResult>;
  // Passwordless email sign-in. sendEmailLink stores the email in
  // localStorage so completeEmailLink can verify it on the action-code
  // landing route.
  sendEmailLink: (email: string, redirectUrl: string) => Promise<AuthResult>;
  completeEmailLink: (href: string) => Promise<AuthResult>;
  // Applies an out-of-band Firebase action code (verify-email or email
  // revoke). Used by /verificar-email when the action link is a pure
  // verify-email link rather than a sign-in-link. After this resolves
  // successfully, the next /me/identity fetch will see email_verified_at
  // populated by the backend's reconciler.
  applyActionCode: (code: string) => Promise<AuthResult>;
  // In-app phone link for an already-authed user. Calls Firebase
  // linkWithPhoneNumber against the current user (NOT signInWithPhoneNumber),
  // so the user's primary auth session is preserved. After verifyLinkOtp
  // succeeds, callers MUST force a fresh ID token with getIdToken(true) so
  // the Deriva backend sees a verified phone_number claim on POST
  // /me/phone/confirm.
  linkPhone: (phone: string) => Promise<AuthResult>;
  verifyLinkOtp: (code: string) => Promise<AuthResult>;
  // Link an SSO provider to the currently signed-in user. Returns the
  // credential metadata the caller can forward to POST /me/link-provider.
  linkProvider: (provider: SsoProvider) => Promise<AuthResultWith<{ credential: ProviderCredentialMeta }>>;
  // Unlink at the Firebase level — backend mirror call is DELETE
  // /me/link-provider/{provider}. Caller should issue both, ideally
  // backend-first so a 409 last_method_cant_remove blocks the Firebase
  // unlink (which would otherwise leave the user with no auth methods).
  unlinkFirebaseProvider: (provider: SsoProvider | "phone" | "password") => Promise<AuthResult>;
  signOut: () => Promise<void>;
  // forceRefresh=true triggers a fresh Firebase token mint — needed after a
  // provider link adds a new claim (e.g., phone_number). Callers use this
  // immediately before any backend confirm endpoint that reads provider
  // claims off the bearer.
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
};

// Map Firebase Auth error codes to ES-locale user-facing copy.
// Anything unmapped falls back to the generic message at the call site.
function describeAuthError(err: unknown): { code: string; message: string } {
  const fbErr = err as Partial<AuthError> & { code?: string; message?: string };
  const code = typeof fbErr?.code === "string" ? fbErr.code : "auth/unknown";
  switch (code) {
    case "auth/invalid-phone-number":
      return { code, message: "El número no es válido. Revisa los 8 dígitos." };
    case "auth/missing-phone-number":
      return { code, message: "Ingresa tu número de teléfono." };
    case "auth/quota-exceeded":
    case "auth/too-many-requests":
      return {
        code,
        message: "Recibimos muchos intentos. Espera unos minutos e inténtalo de nuevo."
      };
    case "auth/captcha-check-failed":
      return { code, message: "No pudimos verificar que no eres un robot. Recarga la página." };
    case "auth/network-request-failed":
      return { code, message: "Sin conexión. Revisa tu internet e inténtalo de nuevo." };
    case "auth/invalid-verification-code":
    case "auth/invalid-verification-id":
      return { code, message: "El código no es válido o expiró. Pídenos otro." };
    case "auth/code-expired":
      return { code, message: "El código expiró. Pídenos otro." };
    default:
      return {
        code,
        message: typeof fbErr?.message === "string" && fbErr.message
          ? fbErr.message
          : "Ocurrió un problema. Inténtalo de nuevo."
      };
  }
}

const AuthContext = createContext<AuthContextValue | null>(null);

const RECAPTCHA_CONTAINER_ID = "deriva-recaptcha-container";

const isNative = Capacitor.isNativePlatform();

// Native phone-verification helper. Wraps the plugin's event-based API into a
// Promise that resolves with the verificationId once Firebase has dispatched
// the SMS (or attested via APNS-silent-push on iOS / Play Integrity on
// Android). Caller uses the verificationId with PhoneAuthProvider.credential()
// + signInWithCredential/linkWithCredential on the web JS SDK so onAuthStateChanged
// fires as usual.
//
// signInWithPhoneNumber and linkWithPhoneNumber on the native plugin emit the
// same `phoneCodeSent` event, so this works for both flows.
async function requestNativeVerificationId(phoneNumber: string): Promise<string> {
  let sentListener: { remove: () => Promise<void> } | undefined;
  let failedListener: { remove: () => Promise<void> } | undefined;
  const cleanup = async () => {
    await sentListener?.remove();
    await failedListener?.remove();
  };

  return new Promise<string>((resolve, reject) => {
    FirebaseAuthentication.addListener("phoneCodeSent", async (event) => {
      await cleanup();
      resolve(event.verificationId);
    }).then((handle) => {
      sentListener = handle;
    });
    FirebaseAuthentication.addListener("phoneVerificationFailed", async (event) => {
      await cleanup();
      // Surface the plugin's error message — describeAuthError will pass it
      // through unchanged if it doesn't match a known Firebase code.
      reject(new Error(event.message ?? "phone-verification-failed"));
    }).then((handle) => {
      failedListener = handle;
    });

    FirebaseAuthentication.signInWithPhoneNumber({
      phoneNumber,
      // skipNativeAuth=true is set globally in capacitor.config.ts but pass
      // it again here to be defensive against config drift.
      skipNativeAuth: true
    }).catch(async (err) => {
      await cleanup();
      reject(err);
    });
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const confirmationRef = useRef<ConfirmationResult | null>(null);
  // Separate confirmation ref for in-app phone-link flow. Mixing it with the
  // sign-in confirmation would let a stale signup code accidentally confirm
  // a link mid-flow (and vice versa) if both flows are active in the same
  // session — unlikely but cheap to isolate.
  const linkConfirmationRef = useRef<ConfirmationResult | null>(null);
  const verifierRef = useRef<RecaptchaVerifier | null>(null);
  // Native plugin emits verificationId via event; we hold it here until the
  // verify step runs. Mirrors the role of confirmationRef on web.
  const nativeSignInVerificationIdRef = useRef<string | null>(null);
  const nativeLinkVerificationIdRef = useRef<string | null>(null);

  const queries = useQueryClient();
  const previousUser = useRef<User | null>(null);
  useEffect(() => {
    try {
      const auth = getFirebaseAuth();
      const unsubscribe = onAuthStateChanged(auth, (next) => {
        const old = previousUser.current;
        previousUser.current = next;
        if (old && old.uid !== next?.uid) {
          queries.clear();
          void releasePush(old).catch(() => {});
        }
        if (!old || old.uid !== next?.uid) void syncPush(next).catch(() => {});
        setUser(next);
        setStatus(next ? "authenticated" : "anonymous");
      });
      return () => unsubscribe();
    } catch {
      // Firebase not configured — stay in 'anonymous' so UI renders.
      setStatus("anonymous");
      return;
    }
  }, [queries]);

  const signInWithPhone = useCallback(async (phone: string): Promise<AuthResult> => {
    try {
      if (isNative) {
        // Native: APNS-silent-push (iOS) or Play Integrity (Android) handle
        // verification. No reCAPTCHA — Google's reCAPTCHA backend rejects the
        // capacitor://localhost origin with 401.
        nativeSignInVerificationIdRef.current = await requestNativeVerificationId(phone);
        return { ok: true };
      }
      const auth = getFirebaseAuth();
      if (!verifierRef.current) {
        verifierRef.current = new RecaptchaVerifier(auth, RECAPTCHA_CONTAINER_ID, {
          size: "invisible"
        });
      }
      confirmationRef.current = await signInWithPhoneNumber(
        auth,
        phone,
        verifierRef.current
      );
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const verifyOtp = useCallback(async (code: string): Promise<AuthResult> => {
    try {
      if (isNative) {
        const verificationId = nativeSignInVerificationIdRef.current;
        if (!verificationId) {
          return {
            ok: false,
            code: "auth/no-pending-confirmation",
            message: "No hay un código pendiente de verificación. Solicita uno nuevo."
          };
        }
        // Build a phone credential from (verificationId, smsCode) and sign in
        // via the web JS SDK so onAuthStateChanged + auth.currentUser update
        // exactly as in the web flow.
        const credential = PhoneAuthProvider.credential(verificationId, code);
        await signInWithCredential(getFirebaseAuth(), credential);
        nativeSignInVerificationIdRef.current = null;
        return { ok: true };
      }
      if (!confirmationRef.current) {
        return {
          ok: false,
          code: "auth/no-pending-confirmation",
          message: "No hay un código pendiente de verificación. Solicita uno nuevo."
        };
      }
      await confirmationRef.current.confirm(code);
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const linkPhone = useCallback(async (phone: string): Promise<AuthResult> => {
    try {
      const auth = getFirebaseAuth();
      const current = auth.currentUser;
      if (!current) {
        return {
          ok: false,
          code: "auth/no-current-user",
          message: "Inicia sesión antes de sumar un teléfono."
        };
      }
      if (isNative) {
        // Same native verification path as sign-in; we hand the verificationId
        // to linkWithCredential(currentUser, ...) at confirm time so the link
        // attaches to the existing session instead of starting a new one.
        nativeLinkVerificationIdRef.current = await requestNativeVerificationId(phone);
        return { ok: true };
      }
      if (!verifierRef.current) {
        verifierRef.current = new RecaptchaVerifier(auth, RECAPTCHA_CONTAINER_ID, {
          size: "invisible"
        });
      }
      linkConfirmationRef.current = await linkWithPhoneNumber(
        current,
        phone,
        verifierRef.current
      );
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const verifyLinkOtp = useCallback(async (code: string): Promise<AuthResult> => {
    try {
      if (isNative) {
        const verificationId = nativeLinkVerificationIdRef.current;
        if (!verificationId) {
          return {
            ok: false,
            code: "auth/no-pending-link",
            message: "No hay un código pendiente para sumar el teléfono. Pide otro."
          };
        }
        const current = getFirebaseAuth().currentUser;
        if (!current) {
          return {
            ok: false,
            code: "auth/no-current-user",
            message: "Inicia sesión antes de sumar un teléfono."
          };
        }
        const credential = PhoneAuthProvider.credential(verificationId, code);
        await linkWithCredential(current, credential);
        nativeLinkVerificationIdRef.current = null;
        // Same token-refresh contract as the web path.
        await current.getIdToken(true);
        return { ok: true };
      }
      if (!linkConfirmationRef.current) {
        return {
          ok: false,
          code: "auth/no-pending-link",
          message: "No hay un código pendiente para sumar el teléfono. Pide otro."
        };
      }
      await linkConfirmationRef.current.confirm(code);
      linkConfirmationRef.current = null;
      // Force a fresh ID token so the Deriva confirm endpoint sees the new
      // phone_number claim from Firebase. The caller will read it via
      // getIdToken(true) right after this resolves.
      const current = getFirebaseAuth().currentUser;
      await current?.getIdToken(true);
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const signOut = useCallback(async () => {
    await releasePush(getFirebaseAuth().currentUser).catch(() => {});
    await fbSignOut(getFirebaseAuth());
  }, []);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    const current = getFirebaseAuth().currentUser;
    if (!current) return null;
    return current.getIdToken(forceRefresh);
  }, []);

  // ----- SSO sign-in (Google, Apple) -----
  //
  // Popup-based; redirect-based fallback is the right escape hatch on iOS
  // Safari where popups can be blocked, but we start with popup since it's
  // the simpler primitive. If iOS-Safari Pop-up Blocker becomes a real
  // friction point, swap to signInWithRedirect + getRedirectResult.
  const signInWithGoogle = useCallback(async (): Promise<AuthResult> => {
    try {
      if (isNative) {
        // Native Google Sign-In (GIDSignIn on iOS, Google Sign-In SDK on
        // Android). Returns an OAuth credential we hand to the web JS SDK so
        // auth.currentUser updates the same way as the web popup flow.
        const result = await FirebaseAuthentication.signInWithGoogle({
          skipNativeAuth: true
        });
        const idToken = result.credential?.idToken;
        if (!idToken) {
          return {
            ok: false,
            code: "auth/no-id-token",
            message: "No pudimos obtener tu sesión de Google. Inténtalo de nuevo."
          };
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(getFirebaseAuth(), credential);
        return { ok: true };
      }
      await signInWithPopup(getFirebaseAuth(), new GoogleAuthProvider());
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const signInWithApple = useCallback(async (): Promise<AuthResult> => {
    try {
      if (!appleAvailable()) throw new Error("Apple unavailable");
      if (isNative) {
        await signInWithCredential(getFirebaseAuth(), await nativeAppleCredential());
      } else {
        await signInWithPopup(getFirebaseAuth(), new OAuthProvider("apple.com"));
      }
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  // ----- Email-link sign-in -----
  //
  // sendEmailLink persists the email locally so the action-code landing
  // route (where the user clicks the link from email) can complete the
  // sign-in without asking the user to re-type their address.
  const EMAIL_LINK_KEY = "derivaEmailForSignIn";

  const sendEmailLink = useCallback(async (email: string, redirectUrl: string): Promise<AuthResult> => {
    try {
      await sendSignInLinkToEmail(getFirebaseAuth(), email, {
        url: redirectUrl,
        handleCodeInApp: true
      });
      try {
        window.localStorage.setItem(EMAIL_LINK_KEY, email);
      } catch {
        // Storage unavailable (private mode etc.) — the landing route will
        // prompt the user for their email instead.
      }
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const applyActionCode = useCallback(async (code: string): Promise<AuthResult> => {
    try {
      await fbApplyActionCode(getFirebaseAuth(), code);
      // The one-time code was consumed. A subsequent connection failure
      // must not ask the user to apply it a second time.
      await getFirebaseAuth().currentUser?.getIdToken(true).catch(() => undefined);
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  const completeEmailLink = useCallback(async (href: string): Promise<AuthResult> => {
    try {
      const auth = getFirebaseAuth();
      if (!isSignInWithEmailLink(auth, href)) {
        return {
          ok: false,
          code: "auth/invalid-email-link",
          message: "El enlace ya no es válido. Pídenos otro."
        };
      }
      const stored = (() => {
        try {
          return window.localStorage.getItem(EMAIL_LINK_KEY);
        } catch {
          return null;
        }
      })();
      if (!stored) {
        return {
          ok: false,
          code: "auth/missing-email",
          message: "Necesitamos saber qué email es. Vuelve a iniciar el envío."
        };
      }
      await fbSignInWithEmailLink(auth, stored, href);
      try {
        window.localStorage.removeItem(EMAIL_LINK_KEY);
      } catch {
        // ignore
      }
      return { ok: true };
    } catch (err) {
      console.error("[Deriva]", err);
      return { ok: false, ...describeAuthError(err) };
    }
  }, []);

  // ----- Link SSO provider to existing user -----
  //
  // Returns credential metadata the caller forwards to POST /me/link-provider.
  // The backend records the link in auth_identities; if the same provider
  // subject already belongs to a different user_profile, backend returns
  // 409 provider_taken and the caller surfaces the inline conflict UX.
  const linkProvider = useCallback(
    async (
      provider: SsoProvider
    ): Promise<AuthResultWith<{ credential: ProviderCredentialMeta }>> => {
      try {
        const current = getFirebaseAuth().currentUser;
        if (!current) {
          return {
            ok: false,
            code: "auth/no-current-user",
            message: "Inicia sesión antes de conectar otro método."
          };
        }
        if (provider === "apple.com" && !appleAvailable()) throw new Error("Apple unavailable");
        if (isNative && provider === "apple.com") {
          const result = await linkWithCredential(current, await nativeAppleCredential());
          await current.getIdToken(true);
          const linked = result.user.providerData.find((p) => p.providerId === provider);
          if (!linked?.uid) throw new Error("Missing linked Apple identity");
          return { ok: true, credential: {
            provider, credential_subject: linked.uid, credential_verified: true,
            claims: { provider_id: provider, email: linked.email ?? undefined, display_name: linked.displayName ?? undefined }
          } };
        }
        if (isNative && provider === "google.com") {
          const result = await FirebaseAuthentication.signInWithGoogle({
            skipNativeAuth: true
          });
          const idToken = result.credential?.idToken;
          if (!idToken) {
            return {
              ok: false,
              code: "auth/no-id-token",
              message: "No pudimos obtener tu sesión de Google. Inténtalo de nuevo."
            };
          }
          const oauthCredential = GoogleAuthProvider.credential(idToken);
          const linkResult = await linkWithCredential(current, oauthCredential);
          await current.getIdToken(true);
          const linked = linkResult.user.providerData.find((p) => p.providerId === provider);
          const credential: ProviderCredentialMeta = {
            provider,
            credential_subject: linked?.uid ?? linked?.email ?? result.user?.email ?? "",
            credential_verified: true,
            claims: {
              email: linked?.email ?? result.user?.email ?? undefined,
              display_name: linked?.displayName ?? result.user?.displayName ?? undefined,
              provider_id: provider
            }
          };
          return { ok: true, credential };
        }
        const fbProvider =
          provider === "google.com" ? new GoogleAuthProvider() : new OAuthProvider("apple.com");
        const result: UserCredential = await linkWithPopup(current, fbProvider);
        // Force-refresh so any new claims (email, sub) land on the next bearer.
        await current.getIdToken(true);
        const linked = result.user.providerData.find((p) => p.providerId === provider);
        const credential: ProviderCredentialMeta = {
          provider,
          credential_subject: linked?.uid ?? linked?.email ?? "",
          credential_verified: true,
          claims: {
            email: linked?.email ?? undefined,
            display_name: linked?.displayName ?? undefined,
            provider_id: provider
          }
        };
        return { ok: true, credential };
      } catch (err) {
        console.error("[Deriva]", err);
        return { ok: false, ...describeAuthError(err) };
      }
    },
    []
  );

  const unlinkFirebaseProvider = useCallback(
    async (provider: SsoProvider | "phone" | "password"): Promise<AuthResult> => {
      try {
        const current = getFirebaseAuth().currentUser;
        if (!current) {
          return {
            ok: false,
            code: "auth/no-current-user",
            message: "Inicia sesión antes de desconectar un método."
          };
        }
        await fbUnlink(current, provider);
        await current.getIdToken(true);
        return { ok: true };
      } catch (err) {
        console.error("[Deriva]", err);
        return { ok: false, ...describeAuthError(err) };
      }
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      signInWithPhone,
      verifyOtp,
      signInWithGoogle,
      signInWithApple,
      sendEmailLink,
      completeEmailLink,
      applyActionCode,
      linkPhone,
      verifyLinkOtp,
      linkProvider,
      unlinkFirebaseProvider,
      signOut,
      getIdToken
    }),
    [
      user,
      status,
      signInWithPhone,
      verifyOtp,
      signInWithGoogle,
      signInWithApple,
      sendEmailLink,
      completeEmailLink,
      applyActionCode,
      linkPhone,
      verifyLinkOtp,
      linkProvider,
      unlinkFirebaseProvider,
      signOut,
      getIdToken
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <div id={RECAPTCHA_CONTAINER_ID} />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
