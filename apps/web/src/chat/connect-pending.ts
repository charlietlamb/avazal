import type { ChatProviderId } from "@avazal/schema/chat-ids";
import { useSyncExternalStore } from "react";

const PENDING_WINDOW_MS = 600_000;

let pending: ChatProviderId | null = null;
let expiry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const set = (next: ChatProviderId | null) => {
  pending = next;
  clearTimeout(expiry);
  if (next !== null) {
    expiry = setTimeout(() => set(null), PENDING_WINDOW_MS);
  }
  for (const listener of listeners) {
    listener();
  }
};

export const markConnectPending = (providerId: ChatProviderId) =>
  set(providerId);

export const clearConnectPending = () => set(null);

export const connectPending = () => pending;

export const useConnectPending = (): ChatProviderId | null =>
  useSyncExternalStore(subscribe, connectPending, connectPending);
