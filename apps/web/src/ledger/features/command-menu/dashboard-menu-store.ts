import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

export const setDashboardMenuOpen = (next: boolean) => {
  open = next;
  for (const listener of listeners) {
    listener();
  }
};

export const toggleDashboardMenu = () => setDashboardMenuOpen(!open);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useDashboardMenuOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false
  );
