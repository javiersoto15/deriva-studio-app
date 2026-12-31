import assert from "node:assert/strict";
import test from "node:test";

import { PICTURE_FALLBACK, TRY_FIRST } from "../../src/lib/picture-fallback";

test("a marked file that fails is dropped once, so a dead network cannot loop", () => {
  let onError: ((event: unknown) => void) | undefined;
  let capture: boolean | undefined;
  const document = {
    addEventListener: (type: string, listener: typeof onError, useCapture: boolean) => {
      assert.equal(type, "error");
      onError = listener;
      capture = useCapture;
    }
  };
  new Function("document", PICTURE_FALLBACK)(document);
  assert.equal(capture, true, "image errors do not bubble");

  const marker = Object.keys(TRY_FIRST)[0];
  let marked = true;
  const media: string[] = [];
  const source = {
    set media(value: string) { media.push(value); },
    removeAttribute: (name: string) => { if (name === marker) marked = false; }
  };
  const picture = {
    nodeName: "PICTURE",
    querySelector: (selector: string) => (selector === `source[${marker}]` && marked ? source : null)
  };
  onError?.({ target: { parentNode: picture } });
  onError?.({ target: { parentNode: picture } });
  assert.deepEqual(media, ["not all"]);

  // Other failures on the page are left alone.
  onError?.({ target: { parentNode: { nodeName: "SECTION" } } });
  onError?.({ target: document });
});
