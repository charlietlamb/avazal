import { createContext, use, useSyncExternalStore } from "react";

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

export const RunClock = createContext<Date | null>(null);

const frozen = () => () => undefined;

export function useNow() {
  const nowOverride = use(RunClock);
  const time = useSyncExternalStore(
    nowOverride === null ? subscribe : frozen,
    snapshot,
    snapshot
  );
  return nowOverride ?? new Date(time);
}
