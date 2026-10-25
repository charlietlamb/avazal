import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

const emit = (next: boolean) => {
  open = next;
  for (const listener of listeners) {
    listener();
  }
};

export const openNewMessage = () => emit(true);
export const closeNewMessage = () => emit(false);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useNewMessageOpen = () =>
  useSyncExternalStore(
    subscribe,
    () => open,
    () => false
  );
