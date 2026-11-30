import { hashKey, type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  openSharedStream,
  type PresenceViewer,
} from "@/components/shared/shared-api";

export function useSharedStream(id: string, changed: QueryKey) {
  const queryClient = useQueryClient();
  const [viewers, setViewers] = useState<readonly PresenceViewer[]>([]);
  const changedHash = hashKey(changed);
  useEffect(
    () =>
      openSharedStream(id, {
        onEvent: (event) => {
          if (event._tag === "Presence") {
            setViewers(event.viewers);
            return;
          }
          queryClient.invalidateQueries({
            predicate: (query) => query.queryHash === changedHash,
          });
        },
        onClosed: () => {
          queryClient.invalidateQueries({ queryKey: ["shared", id] });
        },
      }),
    [id, changedHash, queryClient]
  );
  return viewers;
}
