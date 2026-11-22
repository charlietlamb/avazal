import {
  startTransition,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";

type Listener = () => void;

export const createListeners = () => {
  const listeners = new Set<Listener>();
  return {
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    notify: () => {
      for (const listener of listeners) {
        listener();
      }
    },
  };
};

export interface ExternalStore<T> {
  readonly get: () => T;
  readonly serverValue: T;
  readonly set: (next: T) => void;
  readonly subscribe: (listener: Listener) => () => void;
}

export const createStore = <T>(
  initial: T,
  serverValue: T = initial
): ExternalStore<T> => {
  let value = initial;
  const { notify, subscribe } = createListeners();
  return {
    get: () => value,
    serverValue,
    set: (next) => {
      if (Object.is(next, value)) {
        return;
      }
      value = next;
      notify();
    },
    subscribe,
  };
};

export function useStore<T>(store: ExternalStore<T>): T;
export function useStore<T, S>(
  store: ExternalStore<T>,
  select: (value: T) => S
): S;
export function useStore<T, S>(
  store: ExternalStore<T>,
  select?: (value: T) => S
) {
  const read = select ?? ((value: T) => value);
  return useSyncExternalStore(
    store.subscribe,
    () => read(store.get()),
    () => read(store.serverValue)
  );
}

export function useStoreLater<T, S>(
  store: ExternalStore<T>,
  select: (value: T) => S
) {
  const [value, setValue] = useState(() => select(store.get()));
  useEffect(() => {
    const follow = () => startTransition(() => setValue(select(store.get())));
    follow();
    return store.subscribe(follow);
  }, [store, select]);
  return value;
}
