// What a returning member sees before the network answers: their name, backup
// code and points from the last visit, kept in localStorage on their device.
//
// - Nothing else belongs here: no tokens, signed QR, reward codes or contact
//   details. Everything stored is listed in the two types below.
// - It is shown only while Firebase's own record on this device names the same
//   account, and erased as soon as that session ends in any way.
// - It is for display. It never enters the query cache, so nothing that spends
//   points can act on it.
// - Missing, old, damaged or blocked storage means there is nothing to show.
const KEY = "deriva.last-known-member";
// Raise it when the shape changes: other versions, newer or older, are erased.
const VERSION = 1;
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const MAX_LENGTH = 1_000;

type Identity = { name: string; code?: string };
type Balance = { points: number };
type Dated<T> = T & { at: number };
export type LastKnownMember = {
  uid: string;
  identity?: Dated<Identity>;
  balance?: Dated<Balance>;
};

let account: string | null = null;
let known: LastKnownMember | null = null;
// Changes whenever an account stops being the current one, so an answer that
// was requested for one account is never kept for the next.
let sessionNumber = 0;
let readDeviceAccount: () => Promise<string | undefined> = async () => undefined;
const listeners = new Set<() => void>();

function show(next: LastKnownMember | null) {
  if (next === known) return;
  known = next;
  for (const listener of listeners) listener();
}

function erase() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so nothing was kept either.
  }
}

const isRecent = ({ at }: { at: number }) => at <= Date.now() && Date.now() - at < MAX_AGE_MS;

function isUsable({ identity, balance }: LastKnownMember): boolean {
  if (!identity && !balance) return false;
  if (identity) {
    if (typeof identity.name !== "string" || !isRecent(identity)) return false;
    if (identity.code !== undefined && typeof identity.code !== "string") return false;
  }
  return !balance || (Number.isFinite(balance.points) && isRecent(balance));
}

function parse(text: string | null, uid: string): LastKnownMember | null {
  if (!text || text.length > MAX_LENGTH) return null;
  try {
    const { version, ...member } = JSON.parse(text) as LastKnownMember & { version: number };
    return version === VERSION && member.uid === uid && isUsable(member) ? member : null;
  } catch {
    return null;
  }
}

function load(uid: string): LastKnownMember | null {
  try {
    const text = window.localStorage.getItem(KEY);
    const member = parse(text, uid);
    if (text !== null && !member) erase();
    return member;
  } catch {
    return null;
  }
}

function save(member: LastKnownMember) {
  const text = JSON.stringify({ version: VERSION, ...member });
  try {
    if (text.length > MAX_LENGTH) throw new Error("too long");
    window.localStorage.setItem(KEY, text);
    show(member);
  } catch {
    erase();
    show(null);
  }
}

// `read` returns the account in Firebase's record on this device right now.
export function trackDeviceAccount(read: typeof readDeviceAccount) {
  readDeviceAccount = read;
}

// Another tab signed out, or in as someone else. Firebase tells this tab only
// after it has finished loading, which can take seconds.
export function watchOtherTabs() {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY && event.key !== null) return;
    if (!account || !parse(event.newValue, account)) show(null);
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

// Firebase's record on this device names this account.
export function memberOnDevice(uid: string) {
  if (account === uid) return;
  if (account) sessionNumber += 1;
  account = uid;
  show(load(uid));
}

// The session ended.
export function forgetMember() {
  sessionNumber += 1;
  account = null;
  erase();
  show(null);
}

// Call before asking the API; pass the answer to the returned function.
export function startMemberRead() {
  const session = sessionNumber;
  return async (answer: { identity: Identity } | { balance: Balance }): Promise<void> => {
    const uid = account;
    const isCurrent = async () =>
      (await readDeviceAccount().catch(() => undefined)) === uid && session === sessionNumber;
    // Another tab may have ended this session without this one knowing yet. The
    // second check covers a sign-out at the very moment of saving.
    if (!uid || !(await isCurrent())) return;
    const at = Date.now();
    const part =
      "identity" in answer
        ? { identity: { name: answer.identity.name, code: answer.identity.code, at } }
        : { balance: { points: answer.balance.points, at } };
    save({ ...load(uid), uid, ...part });
    if (!(await isCurrent()) && session === sessionNumber) forgetMember();
  };
}

export const lastKnownMember = {
  get(): LastKnownMember | null {
    if (known && !isUsable(known)) known = null;
    return known;
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  }
};
