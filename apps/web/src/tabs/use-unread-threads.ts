import { useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { freshestRow } from "@/mail/use-thread-actions";

const SEPARATOR = "\n";

export function useUnreadThreads(
  threadIds: readonly string[]
): ReadonlySet<string> {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();
  const unread = useSyncExternalStore(
    (listener) => cache.subscribe(listener),
    () =>
      threadIds
        .filter((id) => freshestRow(queryClient, id)?.unread === true)
        .join(SEPARATOR),
    () => ""
  );
  return new Set(unread === "" ? [] : unread.split(SEPARATOR));
}
