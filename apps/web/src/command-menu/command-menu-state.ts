import { useSyncExternalStore } from "react";

interface CommandMenuState {
  readonly open: boolean;
  readonly query: string;
}

const CLOSED: CommandMenuState = { open: false, query: "" };

let state = CLOSED;
const listeners = new Set<() => void>();

const set = (next: CommandMenuState) => {
  if (next.open === state.open && next.query === state.query) {
    return;
  }
  state = next;
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const openCommandMenu = () => set({ open: true, query: "" });

export const closeCommandMenu = () => set(CLOSED);

export const toggleCommandMenu = () => {
  if (state.open) {
    closeCommandMenu();
    return;
  }
  openCommandMenu();
};

export const setCommandMenuQuery = (query: string) => set({ ...state, query });

export const useCommandMenuOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => state.open,
    () => false
  );

export const useCommandMenuQuery = () =>
  useSyncExternalStore(
    subscribe,
    () => state.query,
    () => ""
  );
