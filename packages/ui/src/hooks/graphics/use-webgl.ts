import { useSyncExternalStore } from "react";

const support = { webGl: undefined as boolean | undefined, webGl2: undefined as boolean | undefined };

const probe = (contexts: readonly ("webgl" | "webgl2")[]) => {
  const canvas = document.createElement("canvas");
  return contexts.some((context) => canvas.getContext(context) !== null);
};

const detect = () => {
  support.webGl ??= probe(["webgl2", "webgl"]);
  return support.webGl;
};

const detect2 = () => {
  support.webGl2 ??= probe(["webgl2"]);
  return support.webGl2;
};

const subscribe = () => () => undefined;

export function useWebGl() {
  return useSyncExternalStore(subscribe, detect, () => false);
}

export function useWebGl2() {
  return useSyncExternalStore(subscribe, detect2, () => false);
}
