import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><html><body></body></html>");
const GLOBALS = {
  window,
  document: window.document,
  Node: window.Node,
  Element: window.Element,
  NodeFilter: window.NodeFilter,
};

Object.assign(globalThis, GLOBALS);

export const removeDom = () => {
  for (const name of Object.keys(GLOBALS)) {
    Reflect.deleteProperty(globalThis, name);
  }
  window.close();
};
