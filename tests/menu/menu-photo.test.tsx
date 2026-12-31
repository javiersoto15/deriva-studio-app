import assert from "node:assert/strict";
import test from "node:test";
import { imageConfigDefault } from "next/dist/shared/lib/image-config";
import { hasRemoteMatch } from "next/dist/shared/lib/match-remote-pattern";
import { getImageProps } from "next/image";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { MenuPhoto } from "../../app/(landing)/menu/_components/carta-a/MenuPhoto";
import nextConfig from "../../next.config";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const images = { ...imageConfigDefault, ...(nextConfig as { images: object }).images };
const photo = "https://media.derivastudio.cl/menu/item-mocha.jpg";

function withConfig<T>(config: object, run: () => T): T {
  const env = process.env as Record<string, unknown>;
  // Next inlines this object at build time; process.env itself only holds strings.
  Object.defineProperty(process, "env", { value: { ...env, __NEXT_IMAGE_OPTS: config }, configurable: true, writable: true });
  try {
    return run();
  } finally {
    Object.defineProperty(process, "env", { value: env, configurable: true, writable: true });
  }
}

const render = (src: string) =>
  withConfig(images, () => renderToStaticMarkup(<MenuPhoto src={src} slot="thumb" className="thumb" />));

const allowed = (url: string) => hasRemoteMatch([], images.remotePatterns, new URL(url));

test("a menu photo offers resized files and keeps the original as src", () => {
  const html = render(photo);
  assert.match(html, new RegExp(` src="${photo}"`));
  assert.match(html, /sizes="76px"/);
  const widths = [...html.matchAll(/\/_next\/image\?url=([^&]+)&amp;w=(\d+)&amp;q=75 \2w/g)];
  assert.deepEqual(widths.map((m) => Number(m[2])), [192, 256, 384, 640, 750, 1080, 1920]);
  assert.ok(widths.every((m) => decodeURIComponent(m[1]) === photo));
});

test("any other URL renders as a plain img and never throws", () => {
  for (const src of [
    "https://example.com/menu/a.jpg",
    "http://media.derivastudio.cl/menu/a.jpg",
    "https://media.derivastudio.cl.example.com/menu/a.jpg",
    "https://media.derivastudio.cl/promos/a.jpg",
    `${photo}?w=1`,
    "https://media.derivastudio.cl/menu/old/a.jpg",
    "https://media.derivastudio.cl/menu/logo.svg",
    "//media.derivastudio.cl/menu/a.jpg",
    "/brand/a.png",
    "a.jpg",
    " ",
    "data:image/png;base64,AAAA"
  ]) {
    assert.equal(render(src), `<img alt="" loading="lazy" class="thumb" src="${src}"/>`);
  }
  assert.doesNotThrow(() => render(null as unknown as string));
});

test("the optimizer only accepts menu photos", () => {
  assert.equal(allowed(photo), true);
  for (const url of [
    `${photo}?a=1`,
    "http://media.derivastudio.cl/menu/a.jpg",
    "https://media.derivastudio.cl:8443/menu/a.jpg",
    "https://media.derivastudio.cl/promos/a.jpg",
    "https://media.derivastudio.cl/menu/../promos/a.jpg",
    "https://media.derivastudio.cl/menu/old/a.jpg",
    "https://example.com/menu/a.jpg"
  ]) {
    assert.equal(allowed(url), false, url);
  }
});

test("the custom sizes leave the /menu-display QR as it was", () => {
  const qr = { src: "/brand/deriva-menu-qr-branded.png", alt: "", width: 200, height: 200, priority: true };
  const props = (config: object) => withConfig(config, () => getImageProps(qr).props);
  assert.deepEqual(props(images), props(imageConfigDefault));
});

test("photos in the server HTML are lazy, so Safari shows the menu without waiting for them", () => {
  for (const slot of ["rail", "door", "banner", "card", "offerCard", "thumb", "smallThumb"] as const) {
    const html = withConfig(images, () => renderToStaticMarkup(<MenuPhoto src={photo} slot={slot} className="x" />));
    assert.match(html, /loading="lazy"/, slot);
  }
});
