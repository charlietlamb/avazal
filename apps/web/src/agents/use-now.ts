import { useSyncExternalStore } from "react";

const TICK_MS = 1000;

let now = Date.now();

const subscribe = (notify: () => void) => {
  now = Date.now();
  const timer = setInterval(() => {
    now = Date.now();
    notify();
  }, TICK_MS);
  return () => clearInterval(timer);
};

const snapshot = () => now;

export function useNow() {
  return new Date(useSyncExternalStore(subscribe, snapshot, snapshot));
}
