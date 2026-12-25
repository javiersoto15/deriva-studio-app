import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { SignagePhoto } from "../../src/components/landing/SignagePhoto";

const JPEG = "https://media.derivastudio.cl/promos/photo.jpg";

test("the small copy is offered first and the original stays as the fallback", () => {
  const html = renderToStaticMarkup(createElement(SignagePhoto, { src: JPEG, avif: "/small.avif", className: "photo" }));
  assert.match(html, /<source type="image\/avif" srcSet="\/small\.avif"[^>]* data-try-first=""\/><img class="photo" src="https:\/\/media[^"]+photo\.jpg"/);
});

test("a photo without a small copy is a plain image", () => {
  const html = renderToStaticMarkup(createElement(SignagePhoto, { src: JPEG, className: "photo" }));
  assert.doesNotMatch(html, /<picture|<source/);
  assert.match(html, /<img class="photo" src="https:\/\/media[^"]+photo\.jpg"/);
});
