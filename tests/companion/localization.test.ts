import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parse, TYPE, type MessageFormatElement } from "@formatjs/icu-messageformat-parser";
import { connectionCopy } from "../../src/companion/ui/connection-copy";
import { DRINKS, MILKS, preferenceLabel } from "../../src/companion/preferences";
import { authMessageKey, signInCancelled } from "../../src/i18n/auth-message";
import { locales } from "../../src/i18n/locale";

type Messages = Record<string, Record<string, string>>;
const messages = Object.fromEntries(
  locales.map((locale) => [locale, JSON.parse(readFileSync(`src/i18n/messages/${locale}.json`, "utf8")) as Messages])
) as Record<(typeof locales)[number], Messages>;
const flat = (source: Messages) =>
  Object.entries(source).flatMap(([space, keys]) => Object.entries(keys).map(([key, text]) => [`${space}.${key}`, text] as const));

// The values and tags a screen passes. A translation that drops one loses the
// phone number, the date or the link.
function slots(elements: MessageFormatElement[], found = new Set<string>()): Set<string> {
  for (const element of elements) {
    if (element.type === TYPE.literal || element.type === TYPE.pound) continue;
    found.add(`${element.type === TYPE.tag ? "tag" : "value"}:${element.value}`);
    if (element.type === TYPE.tag) slots(element.children, found);
    if (element.type === TYPE.plural || element.type === TYPE.select) {
      for (const option of Object.values(element.options)) slots(option.value, found);
    }
  }
  return found;
}

test("English and Portuguese have every Spanish message, with the same values and links", () => {
  const spanish = new Map(flat(messages.es));
  for (const locale of ["en", "pt-BR"] as const) {
    const translated = new Map(flat(messages[locale]));
    assert.deepEqual([...translated.keys()].sort(), [...spanish.keys()].sort());
    for (const [key, text] of translated) {
      assert.ok(text.trim(), `${locale} ${key} is empty`);
      assert.deepEqual([...slots(parse(text))].sort(), [...slots(parse(spanish.get(key)!))].sort(), `${locale} ${key}`);
    }
  }
  for (const locale of locales) {
    assert.deepEqual(Object.keys(connectionCopy[locale]), Object.keys(connectionCopy.es));
  }
});

test("sign-in errors use the member's language, never Firebase's own text", () => {
  for (const code of ["auth/too-many-requests", "auth/credential-already-in-use", "auth/internal-error", "auth/unknown"]) {
    for (const locale of locales) assert.ok(messages[locale].authErrors[authMessageKey(code)]);
  }
  assert.equal(authMessageKey("auth/internal-error"), "unknown");
  assert.equal(authMessageKey("auth/internal-error", "send_failed"), "send_failed");
});

test("closing the Google or Apple window is not an error, but a failure is", () => {
  assert.ok(signInCancelled({ code: "auth/popup-closed-by-user", message: "" }));
  assert.ok(signInCancelled({
    code: "auth/unknown",
    message: "The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)"
  }));
  assert.equal(signInCancelled({
    code: "auth/unknown",
    message: "The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1000.)"
  }), false);
  assert.equal(signInCancelled({ code: "auth/network-request-failed", message: "Network error" }), false);
});

test("preferences keep the stored Spanish value and translate only its label", () => {
  assert.ok(DRINKS.includes("Filtrado V60") && MILKS.includes("Avena"));
  const english = (key: string) => messages.en.preferences[key];
  assert.equal(preferenceLabel("Avena", english), "Oat");
  assert.equal(preferenceLabel("Cortado", english), "Cortado");
  assert.equal(preferenceLabel("Té de la casa", english), "Té de la casa");
});
