import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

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
export async function mount(node: ReactNode) {
  const root = createRoot(element() as unknown as Element);
  root.render(node);
  await settle();
  return () => root.unmount();
}
