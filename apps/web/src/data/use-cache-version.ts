import {
  type Query,
  type QueryCacheNotifyEvent,
  useQueryClient,
} from "@tanstack/react-query";
import { useState, useSyncExternalStore } from "react";

const changesData = (event: QueryCacheNotifyEvent) =>
  event.type === "removed" ||
  (event.type === "updated" && event.action.type === "success");

export function useCacheVersion(matches: (query: Query) => boolean) {
  const cache = useQueryClient().getQueryCache();
  const [store] = useState(() => {
    let version = 0;
    return {
      read: () => version,
      subscribe: (notify: () => void) =>
        cache.subscribe((event) => {
          if (changesData(event) && matches(event.query)) {
            version += 1;
            notify();
          }
        }),
    };
  });
  return useSyncExternalStore(store.subscribe, store.read, store.read);
}
