import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let open = false;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const setTabMenuOpen = (next: boolean) => {
  if (open === next) {
    return;
  }
  open = next;
  for (const listener of listeners) {
    listener();
  }
};

export const useTabMenuOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false
  );
