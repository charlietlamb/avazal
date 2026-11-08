import { type RefObject, useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
};

export function useFullscreen(target: RefObject<HTMLElement | null>) {
  return useSyncExternalStore(
    subscribe,
    () => target.current !== null && document.fullscreenElement === target.current,
    () => false
  );
}

export const toggleFullscreen = (target: HTMLElement | null) => {
  if (target === null) {
    return;
  }
  if (document.fullscreenElement === target) {
    document.exitFullscreen().catch(() => undefined);
    return;
  }
  target.requestFullscreen().catch(() => undefined);
};
