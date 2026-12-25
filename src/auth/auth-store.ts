import type { User } from "firebase/auth";

export type AuthStatus = "loading" | "authenticated" | "anonymous";
export type AuthState = { readonly user: User | null; readonly status: AuthStatus };

export const LOADING_AUTH_STATE: AuthState = { user: null, status: "loading" };

// Firebase often answers while the page's own chunk is still downloading. When
// the answer lived in React context, publishing it made React retry hydrating
// the waiting page in a tight loop until the chunk arrived. A store reaches
// only components that are already mounted; the rest read the current value
// when they hydrate, so nothing is delayed and nothing loops.
export function createAuthStore() {
  let state = LOADING_AUTH_STATE;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next: AuthState) {
      if (next.user === state.user && next.status === state.status) return;
      state = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    }
  };
}
