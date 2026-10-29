import { useSyncExternalStore } from "react";

let anchor = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useTabWindowAnchor = () =>
  useSyncExternalStore(
    subscribe,
    () => anchor,
    () => 0
  );

export const keepTabWindow = (start: number) => {
  if (start === anchor) {
    return;
  }
  anchor = start;
  for (const listener of listeners) {
    listener();
  }
};
