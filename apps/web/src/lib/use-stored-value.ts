import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const memory = new Map<string, string>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const read = (key: string) => {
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

export function useStoredValue(key: string, serverValue: string | null) {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => serverValue
  );
  const store = (next: string) => {
    write(key, next);
    for (const listener of listeners) {
      listener();
    }
  };
  return { value, store };
}
