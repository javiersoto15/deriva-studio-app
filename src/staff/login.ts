import { GoogleAuthProvider } from "firebase/auth";

/** Always asks which account: tablets are shared, and the last person's must not be reused. */
export function googleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

/** What to tell someone whose sign-in failed. Empty when they closed the Google window themselves. */
export function loginMessage(error: unknown): string {
  switch ((error as { code?: unknown } | null)?.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "";
    case "auth/popup-blocked":
      return "El navegador bloqueó la ventana de Google. Permítela e inténtalo de nuevo.";
    case "auth/account-exists-with-different-credential":
      return "Ese correo ya tiene otra forma de entrar. Usa tu correo y contraseña.";
    case "auth/operation-not-allowed":
    case "auth/unauthorized-domain":
    case "auth/operation-not-supported-in-this-environment":
      return "No se puede entrar con Google desde aquí. Usa tu correo y contraseña.";
    case "auth/user-disabled":
      return "Esta cuenta está desactivada. Habla con un encargado.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "El correo o la contraseña no coinciden.";
    case "auth/invalid-email":
      return "Ingresa un correo válido.";
    case "auth/too-many-requests":
      return "Hay muchos intentos. Espera unos minutos.";
    case "auth/network-request-failed":
      return "Sin conexión. Revisa la red e inténtalo de nuevo.";
    default:
      return "No pudimos abrir la sesión. Inténtalo de nuevo.";
  }
}
