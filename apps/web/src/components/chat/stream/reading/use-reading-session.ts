import { hashKey, type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useMemo, useSyncExternalStore } from "react";

export function useReadingSession(queryKey: QueryKey) {
  const client = useQueryClient();
  const hash = hashKey(queryKey);
  const session = useMemo(() => {
    let baseline = {};
    let reconciled = false;
    let reading = false;
    return {
      snapshot: () => baseline,
      startReading: () => {
        reading = true;
      },
      subscribe: (notify: () => void) =>
        client.getQueryCache().subscribe((event) => {
          if (
            reconciled ||
            event.query.queryHash !== hash ||
            event.type !== "updated" ||
            event.action.type !== "success" ||
            event.action.manual
          ) {
            return;
          }
          reconciled = true;
          if (!reading) {
            baseline = {};
            notify();
          }
        }),
    };
  }, [client, hash]);
  const baseline = useSyncExternalStore(
    session.subscribe,
    session.snapshot,
    session.snapshot
  );
  return { baseline, startReading: session.startReading };
}
