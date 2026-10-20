import { afterAll, beforeAll } from "bun:test";
import { JSDOM } from "jsdom";

const { window } = new JSDOM("<!doctype html><html><body></body></html>");
const GLOBALS = {
  window,
  document: window.document,
  Node: window.Node,
  Element: window.Element,
  NodeFilter: window.NodeFilter,
};

export const useDom = () => {
  beforeAll(() => {
    Object.assign(globalThis, GLOBALS);
  });
  afterAll(() => {
    for (const name of Object.keys(GLOBALS)) {
      Reflect.deleteProperty(globalThis, name);
    }
  });
};
