import assert from "node:assert/strict";
import test from "node:test";

import { staticAssetUrls } from "../../src/sw/static-assets";

test("lists each script, stylesheet and preloaded font once", () => {
  const html = `<link rel="stylesheet" href="/_next/static/chunks/0garso5~~7npb.css" data-precedence="next"/>
    <link rel="preload" as="script" href="/_next/static/chunks/a.js"/>
    <script src="/_next/static/chunks/a.js" async=""></script>
    <link rel="icon" href="/icon?17a9"/><script src="https://apis.google.com/js/api.js"></script>`;
  const link = '</_next/static/media/x.p.woff2>; rel=preload; as="font", </_next/static/media/y.p.woff2>; rel=preload';
  assert.deepEqual(staticAssetUrls(html, link), [
    "/_next/static/chunks/0garso5~~7npb.css",
    "/_next/static/chunks/a.js",
    "/_next/static/media/x.p.woff2",
    "/_next/static/media/y.p.woff2"
  ]);
});

test("skips the noModule polyfill and filenames cut in half inside the RSC payload", () => {
  const html = `<script src="/_next/static/chunks/polyfill.js" noModule=""></script>
    <script>self.__next_f.push([1,":HL[\\"/_next/static/media/8b"])</script>
    <script>self.__next_f.push([1,"d765.woff2\\"]"])</script>`;
  assert.deepEqual(staticAssetUrls(html, null), []);
});
