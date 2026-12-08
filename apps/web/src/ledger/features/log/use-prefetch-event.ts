import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { chainKeys, chainPreviewOptions } from "@/ledger/queries/chain-queries";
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

export function useHoverPrefetch(id: string, chainId: string | undefined) {
  const client = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const cancel = () => clearTimeout(timer.current);
  const schedule = () => {
    cancel();
    timer.current = setTimeout(() => {
      client.prefetchQuery(quietly(id));
      if (
        chainId &&
        client.isFetching({ queryKey: chainKeys.details() }) === 0
      ) {
        client.prefetchQuery({
          ...chainPreviewOptions(chainId),
          meta: { inlineErrors: true },
          retry: false,
        });
      }
    }, HOVER_INTENT_MS);
  };
  return { schedule, cancel };
}
