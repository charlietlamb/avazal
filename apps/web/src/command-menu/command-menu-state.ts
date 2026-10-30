import { useSyncExternalStore } from "react";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";

interface CommandMenuState {
  readonly app: CommandMenuApp;
  readonly open: boolean;
  readonly query: string;
}

const CLOSED: CommandMenuState = { app: "all", open: false, query: "" };

let state = CLOSED;
const listeners = new Set<() => void>();

const set = (next: CommandMenuState) => {
  if (
    next.app === state.app &&
    next.open === state.open &&
    next.query === state.query
  ) {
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

const openCommandMenu = () => set({ ...CLOSED, open: true });

export const closeCommandMenu = () => set(CLOSED);

export const toggleCommandMenu = () => {
  if (state.open) {
    closeCommandMenu();
    return;
  }
  openCommandMenu();
};

export const openCommandMenuWith = (query: string, app: CommandMenuApp) =>
  set({ app, open: true, query });

export const setCommandMenuQuery = (query: string) => set({ ...state, query });

export const setCommandMenuApp = (app: CommandMenuApp) =>
  set({ ...state, app });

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

export const useCommandMenuApp = () =>
  useSyncExternalStore(
    subscribe,
    () => state.app,
    () => CLOSED.app
  );
