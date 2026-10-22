import { Option, Schema } from "effect";
import { useSyncExternalStore } from "react";
import {
  closeTab,
  openTab,
  type ThreadTab,
  ThreadTabs,
} from "@/mail/thread-tabs";

const STORAGE_KEY = "avazal:tabs:v1";
const EMPTY: readonly ThreadTab[] = [];
const decodeTabs = Schema.decodeUnknownOption(Schema.parseJson(ThreadTabs));
const listeners = new Set<() => void>();
let cache: readonly ThreadTab[] | null = null;
let persisting = true;

const readStored = (): readonly ThreadTab[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null
      ? EMPTY
      : Option.getOrElse(decodeTabs(stored), () => EMPTY);
  } catch {
    return EMPTY;
  }
};

const snapshot = () => {
  cache ??= readStored();
  return cache;
};

const persist = (tabs: readonly ThreadTab[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
    return true;
  } catch {
    return false;
  }
};

const write = (tabs: readonly ThreadTab[]) => {
  if (tabs === cache) {
    return;
  }
  cache = tabs;
  if (persisting) {
    persist(tabs);
  }
  for (const listener of listeners) {
    listener();
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const rememberTab = (tab: ThreadTab) => write(openTab(snapshot(), tab));

export const previewTabs = (tabs: readonly ThreadTab[]) => {
  persisting = false;
  write(tabs);
};

export const forgetTab = (id: string) => {
  const { tabs, next } = closeTab(snapshot(), id);
  write(tabs);
  return next;
};

export const keepOnlyTab = (id: string | null) =>
  write(snapshot().filter((tab) => tab.id === id));

export function useThreadTabs() {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}
