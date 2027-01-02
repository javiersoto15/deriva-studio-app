import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import type { User } from "firebase/auth";
import { companionFetch } from "./companion-fetch";

export type Preferences = { available: boolean; enabled: boolean };
const base = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080") + "/me/push";
const storageKey = "deriva.push.installation";
const vapid = process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY;
const native = Capacitor.isNativePlatform();
export class PermissionDenied extends Error {}

export function pushSupported() {
  if (native) return process.env.NEXT_PUBLIC_NATIVE_PUSH === "true" && Capacitor.isPluginAvailable("PushNotifications");
  return Boolean(vapid && typeof window !== "undefined" && window.isSecureContext &&
    "Notification" in window && "PushManager" in window && "serviceWorker" in navigator);
}

function binding() {
  const value = localStorage.getItem(storageKey);
  if (!value) return null;
  const data = JSON.parse(value);
  if (typeof data.uid !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(data.id)) return null;
  return data as { id: string; uid: string };
}

export function registeredHere(uid: string) {
  return binding()?.uid === uid && (native || Notification.permission === "granted");
}

async function request(user: User, path: string, method: string, body?: unknown) {
  const token = await user.getIdToken();
  const res = await companionFetch(base + path, {
    method, cache: "no-store",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (!res.ok) throw new Error("Push request failed: " + res.status);
  if (res.status !== 204) return res.json();
}

export async function preferences(user: User): Promise<Preferences> {
  return request(user, "/preferences", "GET");
}

async function destination() {
  if (!native) {
    if (!vapid) throw new Error("Web push unavailable");
    if (await Notification.requestPermission() !== "granted") throw new PermissionDenied();
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration?.active) throw new Error("Worker unavailable");
    const manager = registration.pushManager;
    const sub = await manager.getSubscription() ?? await manager.subscribe({
      userVisibleOnly: true, applicationServerKey: vapid
    });
    return { platform: "web", subscription: { endpoint: sub.endpoint, keys: sub.toJSON().keys } };
  }
  if ((await PushNotifications.requestPermissions()).receive !== "granted") throw new PermissionDenied();
  const listeners: PluginListenerHandle[] = [];
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const token = await new Promise<string>((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error("Registration timed out")), 20000);
      void (async () => {
        listeners.push(await PushNotifications.addListener("registration", result => resolve(result.value)));
        listeners.push(await PushNotifications.addListener("registrationError", () => reject(new Error("Registration failed"))));
        await PushNotifications.register();
      })().catch(reject);
    });
    return { platform: Capacitor.getPlatform(), token };
  } finally {
    clearTimeout(timeout);
    await Promise.allSettled(listeners.map(handle => handle.remove()));
  }
}

async function unsubscribe() {
  if (native) await PushNotifications.unregister();
  else await (await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription())?.unsubscribe();
}

let generation = 0;
export async function changePush(user: User, enabled: boolean) {
  const attempt = ++generation;
  if (!enabled) {
    await request(user, "/preferences", "PUT", { enabled: false });
    if (binding()?.uid === user.uid) {
      localStorage.removeItem(storageKey);
      await unsubscribe().catch(() => {});
    }
    return;
  }
  const device = await destination();
  if (attempt !== generation) throw new Error("Session changed");
  const prior = binding();
  const id = prior?.uid === user.uid ? prior.id : crypto.randomUUID();
  const path = "/devices/" + id;
  await request(user, "/preferences", "PUT", { enabled: true });
  if (attempt !== generation) throw new Error("Session changed");
  await request(user, path, "PUT", device);
  try {
    if (attempt !== generation) throw new Error("Session changed");
    localStorage.setItem(storageKey, JSON.stringify({ uid: user.uid, id }));
  } catch (error) {
    await request(user, path, "DELETE");
    throw error;
  }
}

// Always finish local sign-out, even when the outgoing session has expired.
export async function releasePush(user: User | null) {
  generation++;
  if (!user || !pushSupported()) return;
  const previous = binding();
  if (!previous || previous.uid !== user.uid) return;
  localStorage.removeItem(storageKey);
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.allSettled([request(user, "/devices/" + previous.id, "DELETE"), unsubscribe()]),
      new Promise(resolve => { timeout = setTimeout(resolve, 3000); })
    ]);
  } finally { clearTimeout(timeout); }
}
