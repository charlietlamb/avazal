import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { eventOptions } from "@/ledger/queries/log-queries";

const HOVER_INTENT_MS = 120;

const quietly = (id: string) => {
  const options = eventOptions(id);
  return { ...options, meta: { ...options.meta, inlineErrors: true as const } };
};

export function usePrefetchEvents(ids: readonly (string | undefined)[]) {
  const client = useQueryClient();
  const key = ids.join(" ");
  useEffect(() => {
    for (const id of key.split(" ")) {
      if (id) {
        client.prefetchQuery(quietly(id));
      }
    }
  }, [client, key]);
}

export function useHoverPrefetch(id: string) {
  const client = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return {
    onMouseEnter: () => {
      clearTimeout(timer.current);
      timer.current = setTimeout(
        () => client.prefetchQuery(quietly(id)),
        HOVER_INTENT_MS
      );
    },
    onMouseLeave: () => clearTimeout(timer.current),
  };
}
