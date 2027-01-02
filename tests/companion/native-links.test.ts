import test from "node:test";
import assert from "node:assert/strict";
import { androidAssociation, appOrigin, companionPath } from "../../src/lib/companion-links";

test("external links keep only supported routes and parameters", () => {
  for (const path of ["/carta/origen/house", "/cartera/como-funciona", "/canjear/free_pastry", "/hoy", "/sumar-visita"]) {
    assert.equal(companionPath(appOrigin + path + "?next=other"), path);
  }
  assert.equal(companionPath(appOrigin + "/actividad?ver=boletas&next=bad"), "/actividad?ver=boletas");
  assert.equal(companionPath(appOrigin + "/actividad?ver=boletas&ver=x"), "/actividad");
  assert.equal(companionPath(appOrigin + "/feedback/claim_12"), "/feedback?order=claim_12");
  assert.equal(companionPath(appOrigin + "/feedback?order=claim_12&x=x"), "/feedback?order=claim_12");
  for (const link of ["http://app.derivastudio.cl/carta", "https://other.example/hoy", "https://me@app.derivastudio.cl/hoy",
    appOrigin + "/admin", appOrigin + "/carta/%2Fother", appOrigin + "/ingresar/verificar", "deriva://hoy"]) {
    assert.equal(companionPath(link), null);
  }
});

test("verification links keep action fields but no external redirect", () => {
  const url = appOrigin + "/verificar-email?mode=signIn&oobCode=example&apiKey=test";
  assert.equal(companionPath(url + "&continueUrl=https://other.example"), url.slice(appOrigin.length));
  assert.equal(companionPath(url + "&mode=verifyEmail"), null);
  assert.equal(companionPath(appOrigin + "/verificar-email?mode=verifyEmail"), null);
  assert.equal(companionPath(url.replace("signIn", "resetPassword")), null);
});

test("Android association needs a valid release fingerprint and rejects partial configuration", () => {
  const sample = Array(32).fill("AB").join(":");
  assert.deepEqual(androidAssociation(undefined), []);
  assert.deepEqual(androidAssociation(sample + ",invalid"), []);
  assert.deepEqual(androidAssociation(sample.toLowerCase())[0].target.sha256_cert_fingerprints, [sample]);
});
