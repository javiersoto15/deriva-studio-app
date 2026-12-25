import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createElement, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import esMessages from "../../src/i18n/messages/es.json";
import { settle, until } from "../auth/react-root";

process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.test";
process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "key";
process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN = "example.test";
process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "project";
process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "app";

// Just enough DOM to read what a page says and links to.
class FakeNode {
  nodeType = 1;
  namespaceURI = "http://www.w3.org/1999/xhtml";
  nodeName: string;
  tagName: string;
  style = { setProperty() {} } as Record<string, unknown>;
  attributes: Record<string, string> = {};
  children: FakeNode[] = [];
  nodeValue = "";
  constructor(name: string) {
    this.nodeName = this.tagName = name.toUpperCase();
  }
  get ownerDocument() {
    return document;
  }
  get textContent(): string {
    return this.nodeValue + this.children.map((child) => child.textContent).join("");
  }
  set textContent(text: string) {
    this.children = text ? [Object.assign(new FakeNode("#text"), { nodeValue: text })] : [];
  }
  addEventListener() {}
  removeEventListener() {}
  setAttribute(name: string, value: string) {
    this.attributes[name] = String(value);
  }
  removeAttribute(name: string) {
    delete this.attributes[name];
  }
  removeChild(node: FakeNode) {
    this.children = this.children.filter((child) => child !== node);
  }
  appendChild(node: FakeNode) {
    this.insertBefore(node, null);
  }
  insertBefore(node: FakeNode, before: FakeNode | null) {
    this.removeChild(node);
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
  }
  all(): FakeNode[] {
    return [this, ...this.children.flatMap((child) => child.all())];
  }
}
const document = Object.assign(new FakeNode("#document"), {
  nodeType: 9,
  documentElement: new FakeNode("html"),
  visibilityState: "visible",
  createElement: (name: string) => new FakeNode(name),
  createElementNS: (_: string, name: string) => new FakeNode(name),
  createTextNode: (text: string) => Object.assign(new FakeNode("#text"), { nodeType: 3, nodeValue: text })
});

const KEY = "deriva.last-known-member";
const storage = new Map<string, string>();
let blocked = false;
Object.assign(globalThis, {
  document,
  window: {
    document,
    HTMLIFrameElement: class {},
    location: { hostname: "localhost", pathname: "/cartera", href: "https://example.test/cartera" },
    localStorage: {
      getItem(key: string) {
        if (blocked) throw new Error("blocked");
        return storage.get(key) ?? null;
      },
      setItem(key: string, value: string) {
        if (blocked) throw new Error("blocked");
        storage.set(key, value);
      },
      removeItem: (key: string) => void storage.delete(key)
    },
    addEventListener() {},
    removeEventListener() {}
  }
});
// Links wait for an idle moment to preload; here it never comes.
Object.assign(globalThis, {
  self: { location: window.location, requestIdleCallback: () => 0, cancelIdleCallback() {} }
});

const sent: string[] = [];
let answer: (path: string) => unknown;
globalThis.fetch = (async (input: Request | string, init?: RequestInit) => {
  const path = new URL(new Request(input, init).url).pathname;
  sent.push(path);
  const body = answer(path);
  return body === undefined ? new Promise(() => {}) : Response.json(body);
}) as typeof fetch;

beforeEach(async () => {
  const { forgetMember } = await import("../../src/auth/last-known-member");
  forgetMember();
  storage.clear();
  blocked = false;
  sent.length = 0;
  answer = () => undefined;
});

async function openPage(page: ComponentType, { params = {}, deviceAccount = async () => "a" } = {}) {
  await import("../../src/api/hooks");
  const { AuthProvider } = await import("../../src/auth/provider");
  const { getFirebaseAuth } = await import("../../src/auth/firebase");
  const auth = getFirebaseAuth();
  await auth.authStateReady();
  // Signed in, with the account check still running.
  auth.onAuthStateChanged = (() => () => {}) as never;
  (auth as { currentUser: unknown }).currentUser = { uid: "a", getIdToken: async () => "token" };
  const { memberOnDevice, trackDeviceAccount } = await import("../../src/auth/last-known-member");
  trackDeviceAccount(deviceAccount);
  memberOnDevice("a");

  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const routes: string[] = [];
  const router = { replace: (to: string) => routes.push(to), push() {}, back() {}, prefetch() {} };
  const container = new FakeNode("div");
  const root = createRoot(container as unknown as Element);
  const providers: [ComponentType<never>, object][] = [
    [AppRouterContext.Provider as never, { value: router }],
    [PathParamsContext.Provider as never, { value: params }],
    [NextIntlClientProvider as never, { locale: "es", messages: esMessages, timeZone: "America/Santiago" }],
    [QueryClientProvider as never, { client }],
    [AuthProvider as never, {}]
  ];
  root.render(
    providers.reduceRight((child, [Provider, props]) => createElement(Provider, props as never, child), createElement(page))
  );
  await until(() => container.children.length > 0 || routes.length > 0);
  await settle();
  return {
    text: () => container.textContent,
    links: () => container.all().map((node) => node.attributes.href).filter(Boolean),
    routes,
    close() {
      root.unmount();
      client.clear();
    }
  };
}
const remember = (points = 423) => {
  const at = Date.now();
  storage.set(
    KEY,
    JSON.stringify({
      version: 1,
      uid: "a",
      identity: { name: "Ana Prueba", code: "487219", at },
      balance: { points, at }
    })
  );
};
const codigo = async () => (await import("../../app/(companion)/codigo/page")).default;
const cartera = async () => (await import("../../app/(companion)/cartera/page")).default;

test("/codigo shows name, code and a balance marked as old before the API answers", async () => {
  remember();
  const page = await openPage(await codigo());
  assert.match(page.text(), /Ana Prueba/);
  assert.match(page.text(), /4 8 7 2 1 9/);
  assert.match(page.text(), /Actualizando423 pts/);
  page.close();
});

test("/codigo replaces a code and balance that changed on the server", async () => {
  remember();
  answer = (path) =>
    path === "/me"
      ? { id: "m", name: "Ana Nueva", member_qr_backup_code: "111111" }
      : path === "/me/balance"
        ? { balance: 5, next_reward: null }
        : undefined;
  // Saving the answer never finishes here: the page must not wait for it.
  const page = await openPage(await codigo(), { deviceAccount: () => new Promise(() => {}) });
  await until(() => /Ana Nueva/.test(page.text()) && /5 pts/.test(page.text()));
  assert.match(page.text(), /Ana Nueva/);
  assert.match(page.text(), /1 1 1 1 1 1/);
  assert.match(page.text(), /Saldo5 pts/);
  assert.doesNotMatch(page.text(), /Ana Prueba|4 8 7 2 1 9|423|actualizando/i);
  page.close();
});

test("/cartera marks an old balance and offers nothing to redeem with it", async () => {
  remember(99_999);
  const page = await openPage(await cartera());
  assert.match(page.text(), /Actualizando99999pts/);
  assert.doesNotMatch(page.text(), /Canjear/);
  assert.deepEqual(page.links().filter((href) => href.startsWith("/canjear")), []);
  page.close();
});

test("/canjear asks for no redemption code until the API confirms the reward", async () => {
  remember(99_999);
  const page = await openPage((await import("../../app/(companion)/canjear/[rewardId]/page")).default, {
    params: { rewardId: "r1" }
  });
  assert.deepEqual(sent, ["/me/rewards"]);
  page.close();
});

test("/hoy greets by name before the API answers", async () => {
  remember();
  const { Greeting } = await import("../../app/(companion)/hoy/_components/Greeting");
  const page = await openPage((() => createElement(Greeting, { shortDate: "x" })) as ComponentType);
  assert.match(page.text(), /, Ana\./);
  page.close();
});

test("/inicio sends a returning member to /hoy without waiting, and nobody else", async () => {
  const { RedirectIfAuthed } = await import("../../app/(companion)/inicio/_components/RedirectIfAuthed");
  const Page = (() => createElement("p", null, createElement(RedirectIfAuthed))) as ComponentType;
  const stranger = await openPage(Page);
  assert.deepEqual(stranger.routes, []);
  stranger.close();
  (await import("../../src/auth/last-known-member")).forgetMember();
  remember();
  const member = await openPage(Page);
  assert.deepEqual(member.routes, ["/hoy"]);
  member.close();
});

test("with nothing stored, or storage blocked, the pages load as they did before", async () => {
  for (const load of [codigo, cartera]) {
    const Page = await load();
    const empty = await openPage(Page);
    const before = empty.text();
    empty.close();
    assert.doesNotMatch(before, /actualizando|Ana|4 8 7/i);
    remember();
    blocked = true;
    (await import("../../src/auth/last-known-member")).forgetMember();
    const page = await openPage(Page);
    assert.equal(page.text(), before);
    page.close();
    blocked = false;
  }
});

test("a visit stores what the API answered", async () => {
  answer = (path) =>
    path === "/me"
      ? { id: "m", name: "Ana", member_qr_backup_code: "111111", phone: "+569", email: "a@example.test" }
      : path === "/me/balance"
        ? { balance: 5, next_reward: null }
        : undefined;
  const page = await openPage(await codigo());
  await until(() => /"points":5/.test(storage.get(KEY) ?? "") && /111111/.test(storage.get(KEY) ?? ""));
  assert.match(storage.get(KEY) ?? "", /"name":"Ana","code":"111111"/);
  assert.doesNotMatch(storage.get(KEY) ?? "", /569|example/);
  page.close();
});
