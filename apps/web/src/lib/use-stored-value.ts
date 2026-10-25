import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const readStoredValue = (key: string) => {
  const remembered = memory.get(key);
  if (remembered !== undefined) {
    return remembered;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string) => {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    return;
  }
};

export const storeValue = (key: string, next: string) => {
  write(key, next);
  for (const listener of listeners) {
    listener();
  }
};

export function useStoredValue(key: string, serverValue: string | null) {
  const value = useSyncExternalStore(
    subscribe,
    () => readStoredValue(key),
    () => serverValue
  );
  const store = (next: string) => storeValue(key, next);
  return { value, store };
}
