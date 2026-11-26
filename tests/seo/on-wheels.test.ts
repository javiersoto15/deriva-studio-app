import assert from "node:assert/strict";
import { test } from "node:test";
import { GET as getLlmsTxt } from "../../app/llms.txt/route";
import sitemap from "../../app/sitemap";
import { buildLocalBusinessGraph } from "../../src/seo/local-business";
import {
  buildOnWheelsGraph,
  ON_WHEELS_DESCRIPTION,
  ON_WHEELS_EMAIL,
  ON_WHEELS_URL
} from "../../src/seo/on-wheels";

test("On Wheels links its event service to the canonical page and existing café entity", () => {
  const [page, service] = buildOnWheelsGraph()["@graph"];
  const siteEntities = buildLocalBusinessGraph()["@graph"].map((node) => node["@id"]);

  assert.equal(page.url, ON_WHEELS_URL);
  assert.deepEqual(page.mainEntity, { "@id": service["@id"] });
  assert.equal(service["@type"], "Service");
  assert.ok(siteEntities.some((id) => id === service.provider?.["@id"]));
  assert.deepEqual(service.areaServed, { "@type": "City", name: "Santiago de Chile" });
  assert.ok(sitemap().some(({ url }) => url === ON_WHEELS_URL));
});

test("the discovery brief points assistants to the existing public quote flow", async () => {
  const brief = await getLlmsTxt().text();

  assert.ok(brief.includes(ON_WHEELS_DESCRIPTION));
  assert.ok(brief.includes(`${ON_WHEELS_URL}#cotizar`));
  assert.ok(brief.includes(ON_WHEELS_EMAIL));
  assert.match(brief, /El valor depende del número de personas y de cafés/);
});
