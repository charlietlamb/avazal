import type { MediaSnapshot, MediaStore } from "@avazal/ui/lib/media-store";
import { useSyncExternalStore } from "react";

export function useMediaSelect<T>(
  store: MediaStore,
  select: (media: MediaSnapshot) => T
): T {
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.get())
  );
}
