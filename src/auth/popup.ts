import { type PopupRedirectResolver, browserPopupRedirectResolver } from "firebase/auth";
import { getFirebaseAuth } from "./firebase";

type Resolver = { _initialize: (auth: unknown) => Promise<unknown> };

// Firebase takes a resolver class, creates it on first use and offers no public
// way to load its scripts early. This stands in for that class and always hands
// back one shared instance of Firebase's own resolver, so what preloadAuthPopup()
// loads is what the popup calls use. (`_initialize` is private to the SDK. If it
// ever goes away the preload fails quietly and the tap loads the scripts.)
let shared: Resolver | undefined;
function SharedPopupResolver(): Resolver {
  // Created on demand: on the server Firebase exports an error value here.
  const FirebaseResolver = browserPopupRedirectResolver as unknown as new () => Resolver;
  shared ??= new FirebaseResolver();
  // Firebase checks that the instance it cached is an instance of the class.
  SharedPopupResolver.prototype = FirebaseResolver.prototype;
  return shared;
}

// Every signInWithPopup / linkWithPopup / reauthenticateWithPopup needs this:
// getFirebaseAuth() deliberately has no default resolver.
export const popupResolver = SharedPopupResolver as unknown as PopupRedirectResolver;

// Loads Google's popup helper ahead of the tap. Safari only lets a page open a
// window straight from the tap, so the scripts must already be there. Call it on
// screens with those buttons. Repeat calls are free; the tap retries a failure.
export async function preloadAuthPopup(): Promise<void> {
  try {
    await SharedPopupResolver()._initialize(getFirebaseAuth());
  } catch {
    // Offline, blocked or not configured: the tap reports the error.
  }
}
