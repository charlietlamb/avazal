import { useSyncExternalStore } from "react";
import { createListeners } from "@/lib/storage/external-store";

const { notify, subscribe } = createListeners();
const memory = new Map<string, string>();

const readStoredValue = (key: string) => {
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

const storeValue = (key: string, next: string) => {
  memory.set(key, next);
  try {
    window.localStorage.setItem(key, next);
  } catch {
    return;
  } finally {
    notify();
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
