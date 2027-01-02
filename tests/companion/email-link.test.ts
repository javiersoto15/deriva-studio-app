import assert from "node:assert/strict";
import { test } from "node:test";
import { emailLinkMode, emailLinkProblem } from "../../src/lib/email-link";

const mode = (query: string) => emailLinkMode(new URLSearchParams(query));

test("only sign-in and verification links with a code are run", () => {
  assert.equal(mode("mode=signIn&oobCode=a"), "signIn");
  assert.equal(mode("mode=verifyEmail&oobCode=a"), "verifyEmail");
  for (const query of ["mode=signIn&mode=verifyEmail&oobCode=a", "mode=verifyEmail&oobCode=a&oobCode=b", "mode=resetPassword&oobCode=a", "mode=recoverEmail&oobCode=a", "oobCode=a", "mode=signIn", ""]) {
    assert.equal(mode(query), null, query);
  }
});

test("each failure says what is known, and none claims the email was confirmed", () => {
  assert.equal(emailLinkProblem("auth/invalid-action-code"), "expired");
  assert.equal(emailLinkProblem("auth/expired-action-code"), "expired");
  assert.equal(emailLinkProblem("auth/missing-email"), "other_device");
  assert.equal(emailLinkProblem("auth/network-request-failed"), "offline");
  assert.equal(emailLinkProblem("auth/user-disabled"), "failed");
  assert.equal(emailLinkProblem("auth/unknown"), "failed");
});
