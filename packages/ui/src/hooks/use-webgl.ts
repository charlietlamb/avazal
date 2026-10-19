import { useSyncExternalStore } from "react";

let supported: boolean | undefined;

const detect = () => {
  if (supported === undefined) {
    const canvas = document.createElement("canvas");
    supported =
      canvas.getContext("webgl2") !== null ||
      canvas.getContext("webgl") !== null;
  }
  return supported;
};

const subscribe = () => () => undefined;

export function useWebGl() {
  return useSyncExternalStore(subscribe, detect, () => false);
}
