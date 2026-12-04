import { useSyncExternalStore } from "react";

const SECOND = 1000;

const subscribe = (onTick: () => void) => {
  const timer = setInterval(onTick, SECOND);
  return () => clearInterval(timer);
};

const currentSecond = () => Math.floor(Date.now() / SECOND) * SECOND;

export const useNow = () => useSyncExternalStore(subscribe, currentSecond);
