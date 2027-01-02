import assert from "node:assert/strict";
import test from "node:test";
import type { User } from "firebase/auth";

test("push consent, rotation, failed writes and shared-device cleanup", async () => {
  const stored = new Map<string, string>();
  const calls: string[] = [];
  let prompts = 0, removed = 0, fail = false;
  const sub = { endpoint: "https://web.push.apple.com/test", toJSON: () => ({ keys: {} }),
    unsubscribe: async () => { removed++; return true; } };
  const registration = { active: true, pushManager: { getSubscription: async () => sub } };
  const notification = { permission: "granted", requestPermission: async () => {
    prompts++; return notification.permission;
  } };
  const globals = {
    window: { isSecureContext: true, Notification: notification, PushManager: {} },
    Notification: notification, navigator: { serviceWorker: { getRegistration: async () => registration } },
    localStorage: { getItem: (k: string) => stored.get(k), setItem: (k: string,v: string) => stored.set(k,v),
      removeItem: (k: string) => stored.delete(k) },
    fetch: async (url: string, init: RequestInit) => {
      calls.push(init.method + " " + new URL(url).pathname);
      if (url.endsWith("/preferences")) return Response.json({enabled:true, available:true});
      return new Response(null, {status: fail && init.method === "PUT" ? 409 : 204});
    }
  };
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis,name,{value, configurable:true});
  process.env.NEXT_PUBLIC_WEB_PUSH_PUBLIC_KEY = "test";
  const push = await import("../../src/api/push-device");
  const user = { uid:"one", getIdToken: async () => "test" } as User;
  const other = { uid:"two", getIdToken: async () => "test" } as User;
  await push.syncPush(user);
  assert.equal(calls.length,0);
  notification.permission = "denied";
  await assert.rejects(push.changePush(user,true), push.PermissionDenied);
  assert.equal(calls.length,0);
  notification.permission = "granted";
  fail = true;
  await assert.rejects(push.changePush(user,true));
  assert.equal(removed,1);
  assert.equal(stored.size,0);
  fail = false;
  await push.changePush(user,true);
  const registrationCall = calls.at(-1)!;
  assert.match(registrationCall,/^PUT \/me\/push\/devices\//);
  assert.ok(push.registeredHere(user.uid));
  await assert.rejects(push.changePush(other,true));
  await push.syncPush(user);
  assert.equal(calls.at(-1),registrationCall);
  assert.equal(prompts,3);
  await push.releasePush(other);
  assert.ok(push.registeredHere(user.uid));
  await push.releasePush(user);
  assert.equal(calls.at(-1),registrationCall.replace("PUT","DELETE"));
  assert.equal(stored.size,0);
  await push.changePush(user,true);
  await push.changePush(user,false);
  assert.equal(stored.size,0);
  assert.equal(removed,3);
});
