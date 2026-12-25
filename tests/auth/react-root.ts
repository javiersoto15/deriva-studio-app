import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

// Waits for a result instead of a fixed time, so a busy machine cannot fail a test.
export async function until(done: () => boolean) {
  const giveUp = Date.now() + 10_000;
  while (!done() && Date.now() < giveUp) await new Promise((resolve) => setTimeout(resolve, 5));
}
// Lets anything that should not have happened show up.
export const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

const noop = () => {};
const document = { nodeType: 9, addEventListener: noop, removeEventListener: noop, createElement: element };
function element() {
  return {
    nodeType: 1,
    nodeName: "DIV",
    tagName: "DIV",
    namespaceURI: "http://www.w3.org/1999/xhtml",
    ownerDocument: document,
    addEventListener: noop,
    removeEventListener: noop,
    setAttribute: noop,
    appendChild: noop,
    removeChild: noop
  };
}

// Runs a component's hooks and effects without a DOM library. What it renders
// goes nowhere.
export async function mount(node: ReactNode, ready: () => boolean) {
  const root = createRoot(element() as unknown as Element);
  root.render(node);
  await until(ready);
  await settle();
  return () => root.unmount();
}
