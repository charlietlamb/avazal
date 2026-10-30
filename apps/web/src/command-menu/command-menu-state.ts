import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import type { CommandMenuApp } from "@/command-menu/command-menu-types";

interface CommandMenuState {
  readonly app: CommandMenuApp;
  readonly open: boolean;
  readonly query: string;
}

const CLOSED: CommandMenuState = { app: "all", open: false, query: "" };

let state = CLOSED;
let inlineMenus = 0;
let inlineToggle: (() => void) | null = null;
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

const set = (next: CommandMenuState) => {
  if (
    next.app === state.app &&
    next.open === state.open &&
    next.query === state.query
  ) {
    return;
  }
  state = next;
  notify();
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
  if (!state.open && inlineToggle !== null) {
    inlineToggle();
    return;
  }
  if (state.open) {
    closeCommandMenu();
    return;
  }
  openCommandMenu();
};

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

export const useCommandMenuWanted = () =>
  useSyncExternalStore(
    subscribe,
    () => state.open || inlineMenus > 0,
    () => false
  );

export const useInlineCommandMenu = ({
  open,
  toggle,
}: {
  readonly open: boolean;
  readonly toggle: () => void;
}) => {
  const latest = useRef(toggle);
  useLayoutEffect(() => {
    latest.current = toggle;
  });
  useEffect(() => {
    const route = () => latest.current();
    inlineToggle = route;
    return () => {
      if (inlineToggle === route) {
        inlineToggle = null;
      }
    };
  }, []);
  useEffect(() => {
    if (!open) {
      return;
    }
    inlineMenus += 1;
    notify();
    return () => {
      inlineMenus -= 1;
      notify();
    };
  }, [open]);
};
