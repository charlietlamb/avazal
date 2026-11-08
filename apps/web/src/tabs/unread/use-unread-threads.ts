import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useCacheVersion } from "@/data/use-cache-version";
import { isMailKey } from "@/mail/data/mail-queries";
import { freshestRow } from "@/mail/threads/cached-thread-row";

const SEPARATOR = "\n";

export function useUnreadThreads(
  threadIds: readonly string[]
): ReadonlySet<string> {
  const queryClient = useQueryClient();
  const version = useCacheVersion((query) => isMailKey(query.queryKey));
  const ids = threadIds.join(SEPARATOR);
  return useMemo(
    () =>
      new Set(
        ids === ""
          ? []
          : ids
              .split(SEPARATOR)
              .filter((id) => freshestRow(queryClient, id)?.unread === true)
      ),
    [queryClient, ids, version]
  );
}
