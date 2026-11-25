import { useSyncExternalStore } from "react";

const hosts: HTMLElement[] = [];
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const topHost = () => hosts.at(-1) ?? null;

const notify = () => {
  for (const listener of listeners) {
    listener();
  }
};

export const toastHostRef = () => {
  let claimed: HTMLElement | null = null;
  return (node: HTMLElement | null) => {
    if (claimed !== null) {
      hosts.splice(hosts.indexOf(claimed), 1);
    }
    claimed = node;
    if (node !== null) {
      hosts.push(node);
    }
    notify();
  };
};

export const useToastHost = () =>
  useSyncExternalStore(subscribe, topHost, () => null);
