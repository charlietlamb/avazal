import type { ChatProviderId } from "@avazal/schema/chat/ids";
import { createStore, useStore } from "@/lib/storage/external-store";

const PENDING_WINDOW_MS = 600_000;

const pending = createStore<ChatProviderId | null>(null);
let expiry: ReturnType<typeof setTimeout> | undefined;

const set = (next: ChatProviderId | null) => {
  clearTimeout(expiry);
  if (next !== null) {
    expiry = setTimeout(() => set(null), PENDING_WINDOW_MS);
  }
  pending.set(next);
};

export const markConnectPending = (providerId: ChatProviderId) =>
  set(providerId);

export const clearConnectPending = () => set(null);

export const connectPending = pending.get;

export const useConnectPending = () => useStore(pending);
