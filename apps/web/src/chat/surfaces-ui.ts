import type { ExternalId } from "@avazal/schema/chat-ids";
import type {
  Bookmark,
  FileFilter,
  FileSort,
} from "@avazal/schema/chat-surfaces";
import { useSyncExternalStore } from "react";

export type FilesLayout = "list" | "grid";

interface CellRef {
  readonly columnId: string;
  readonly itemId: ExternalId;
}

export type BookmarkDialog =
  | { readonly kind: "add" }
  | { readonly kind: "edit"; readonly bookmark: Bookmark };

export interface SurfacesUi {
  readonly bookmarkDialog: BookmarkDialog | null;
  readonly editingCell: CellRef | null;
  readonly filter: FileFilter;
  readonly layout: FilesLayout;
  readonly selectedFile: ExternalId | null;
  readonly sort: FileSort;
}

export const INITIAL_SURFACES_UI: SurfacesUi = {
  bookmarkDialog: null,
  editingCell: null,
  filter: "all",
  layout: "list",
  selectedFile: null,
  sort: "recent",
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
