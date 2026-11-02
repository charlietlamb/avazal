import type { ExternalId } from "@avazal/schema/chat-ids";
import type { Bookmark } from "@avazal/schema/chat-surfaces";
import { useSyncExternalStore } from "react";

export type BookmarkDialog =
  | { readonly kind: "add" }
  | { readonly kind: "edit"; readonly bookmark: Bookmark };

export interface SurfacesUi {
  readonly bookmarkDialog: BookmarkDialog | null;
  readonly selectedFile: ExternalId | null;
}

export const INITIAL_SURFACES_UI: SurfacesUi = {
  bookmarkDialog: null,
  selectedFile: null,
};

let current = INITIAL_SURFACES_UI;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setSurfacesUi = (patch: Partial<SurfacesUi>) => {
  current = { ...current, ...patch };
  for (const listener of listeners) {
    listener();
  }
};

export const resetSurfacesUi = (next: SurfacesUi) => {
  current = next;
};

export const useSurfacesUi = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => INITIAL_SURFACES_UI
  );
