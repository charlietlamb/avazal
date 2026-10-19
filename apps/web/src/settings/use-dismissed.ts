import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
const memory = new Set<string>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const read = (key: string) => {
  if (memory.has(key)) {
    return true;
  }
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};

const write = (key: string) => {
  memory.add(key);
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    return;
  }
};

export function useDismissed(key: string) {
  const dismissed = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => true
  );
  const dismiss = () => {
    write(key);
    for (const listener of listeners) {
      listener();
    }
  };
  return { dismissed, dismiss };
}
