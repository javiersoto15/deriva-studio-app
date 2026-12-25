import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";
import {
  forgetMember,
  lastKnownMember,
  memberOnDevice,
  startMemberRead,
  trackDeviceAccount,
  watchOtherTabs
} from "../../src/auth/last-known-member";

const KEY = "deriva.last-known-member";
const DAY = 24 * 60 * 60_000;
const storage = new Map<string, string>();
let blocked = false;
let onStorage: (event: { key: string | null; newValue: string | null }) => void;
const guard = () => {
  if (blocked) throw new DOMException("blocked", "SecurityError");
};
Object.assign(globalThis, {
  window: {
    localStorage: {
      getItem: (key: string) => (guard(), storage.get(key) ?? null),
      setItem: (key: string, value: string) => (guard(), void storage.set(key, value)),
      removeItem: (key: string) => (guard(), void storage.delete(key))
    },
    addEventListener: (_: string, listener: typeof onStorage) => (onStorage = listener)
  }
});

// Firebase's record on this device.
let device: string | undefined;
trackDeviceAccount(async () => device);
watchOtherTabs();

const identity = { name: "Ana Prueba", code: "487219" };
const open = (uid: string) => {
  device = uid;
  memberOnDevice(uid);
};
// The tab is closed: memory is gone, storage stays.
const closeTab = () => {
  const kept = storage.get(KEY);
  forgetMember();
  if (kept) storage.set(KEY, kept);
};
const visit = async (uid = "a") => {
  open(uid);
  await startMemberRead()({ identity });
  await startMemberRead()({ balance: { points: 423 } });
};
const stored = () => JSON.parse(storage.get(KEY) ?? "null");
const edit = (change: (record: ReturnType<typeof stored>) => void) => {
  const record = stored();
  change(record);
  storage.set(KEY, JSON.stringify(record));
};

beforeEach(() => {
  blocked = false;
  device = undefined;
  forgetMember();
  storage.clear();
});

test("a returning member's data is there at the next open", async () => {
  await visit();
  closeTab();
  assert.equal(lastKnownMember.get(), null, "nothing before Firebase says who is signed in");
  open("a");
  assert.equal(lastKnownMember.get()?.identity?.name, "Ana Prueba");
  assert.equal(lastKnownMember.get()?.identity?.code, "487219");
  assert.equal(lastKnownMember.get()?.balance?.points, 423);
});

test("only the listed fields are stored, whatever the API sends", async () => {
  open("a");
  const profile = { ...identity, phone: "+56911111111", email: "ana@example.test", birthday: "01-01", token: "t" };
  await startMemberRead()({ identity: profile });
  await startMemberRead()({ balance: { points: 1, next_reward: { name: "x" } } as { points: number } });
  const { identity: who, balance, ...rest } = stored();
  assert.deepEqual(rest, { version: 1, uid: "a" });
  assert.deepEqual(Object.keys(who).sort(), ["at", "code", "name"]);
  assert.deepEqual(Object.keys(balance).sort(), ["at", "points"]);
});

test("another account never sees it, and it is erased", async () => {
  await visit("a");
  closeTab();
  open("b");
  assert.equal(lastKnownMember.get(), null);
  assert.equal(stored(), null);
});

test("an account switch without a sign-out in between erases it", async () => {
  await visit("a");
  open("b");
  assert.equal(lastKnownMember.get(), null);
  assert.equal(stored(), null);
});

test("an answer requested before the account changed is not kept", async () => {
  open("a");
  const lateAnswer = startMemberRead();
  open("b");
  await lateAnswer({ identity });
  assert.equal(stored(), null);
});

test("an answer that arrives after signing out is not kept", async () => {
  open("a");
  const lateAnswer = startMemberRead();
  forgetMember();
  await lateAnswer({ identity });
  open("a");
  await lateAnswer({ identity });
  assert.equal(stored(), null);
});

test("a tab that has not noticed a sign-out elsewhere does not write it back", async () => {
  open("a");
  for (const now of [undefined, "b"]) {
    device = now;
    await startMemberRead()({ identity });
    assert.equal(stored(), null);
  }
});

test("a sign-out elsewhere at the moment of saving still ends with nothing stored", async () => {
  open("a");
  let checks = 0;
  trackDeviceAccount(async () => ((checks += 1) === 1 ? "a" : undefined));
  await startMemberRead()({ identity });
  trackDeviceAccount(async () => device);
  assert.equal(stored(), null);
  assert.equal(lastKnownMember.get(), null);
});

test("nothing is stored when Firebase's record cannot be read", async () => {
  open("a");
  trackDeviceAccount(() => Promise.reject(new Error("storage")));
  await startMemberRead()({ identity });
  trackDeviceAccount(async () => device);
  assert.equal(stored(), null);
});

test("another tab erasing or replacing it hides it here at once", async () => {
  const other = JSON.stringify({ version: 1, uid: "b", identity: { ...identity, at: Date.now() } });
  for (const event of [{ key: KEY, newValue: null }, { key: null, newValue: null }, { key: KEY, newValue: other }]) {
    await visit("a");
    assert.ok(lastKnownMember.get());
    let told = 0;
    const stop = lastKnownMember.subscribe(() => (told += 1));
    onStorage(event);
    stop();
    assert.equal(lastKnownMember.get(), null);
    assert.equal(told, 1);
    forgetMember();
  }
});

test("a new code or balance from the server replaces the old one", async () => {
  await visit();
  await startMemberRead()({ identity: { name: "Ana Prueba", code: "111111" } });
  await startMemberRead()({ balance: { points: 5 } });
  closeTab();
  open("a");
  assert.equal(lastKnownMember.get()?.identity?.code, "111111");
  assert.equal(lastKnownMember.get()?.balance?.points, 5);
});

const damage: Record<string, () => void> = {
  "seven days old": () => edit((r) => (r.identity.at -= 7 * DAY)),
  "with only the balance seven days old": () => edit((r) => (r.balance.at -= 7 * DAY)),
  "dated in the future": () => edit((r) => (r.identity.at += DAY)),
  "without a date": () => edit((r) => delete r.balance.at),
  "from another version": () => edit((r) => (r.version = 2)),
  "with a balance that is not a number": () => edit((r) => (r.balance.points = "423")),
  "with a name that is not text": () => edit((r) => (r.identity.name = { x: 1 })),
  "with a code that is not text": () => edit((r) => (r.identity.code = 487219)),
  "too long": () => edit((r) => (r.identity.name = "a".repeat(2_000))),
  "that is not JSON": () => storage.set(KEY, "{broken"),
  "that is null": () => storage.set(KEY, "null"),
  empty: () => storage.set(KEY, "")
};
for (const [what, apply] of Object.entries(damage)) {
  test(`a record ${what} is erased and never shown`, async () => {
    await visit();
    closeTab();
    apply();
    open("a");
    assert.equal(lastKnownMember.get(), null);
    assert.equal(storage.has(KEY), false);
  });
}

test("six days old is still shown", async () => {
  await visit();
  closeTab();
  edit((r) => (r.identity.at -= 6 * DAY));
  open("a");
  assert.ok(lastKnownMember.get());
});

test("it also expires in a tab that stays open", async (t) => {
  await visit();
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 7 * DAY });
  assert.equal(lastKnownMember.get(), null);
});

test("an answer over the size limit is not stored", async () => {
  open("a");
  await startMemberRead()({ identity: { name: "a".repeat(2_000), code: "1" } });
  assert.equal(storage.size, 0);
});

test("blocked storage shows nothing, throws nothing and logs nothing", async (t) => {
  const logs = (["log", "warn", "error", "info", "debug"] as const).map((level) => t.mock.method(console, level, () => {}));
  await visit();
  closeTab();
  blocked = true;
  open("a");
  await startMemberRead()({ identity });
  assert.equal(lastKnownMember.get(), null);
  forgetMember();
  assert.deepEqual(logs.map((log) => log.mock.callCount()), [0, 0, 0, 0, 0]);
});
