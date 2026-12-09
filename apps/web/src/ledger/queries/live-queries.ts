import {
  focusManager,
  type QueryClient,
  queryOptions,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect } from "react";
import { ledger, showsSampleData } from "@/ledger/api/ledger";
import { chainKeys } from "@/ledger/queries/chain-queries";
import { inboxKeys } from "@/ledger/queries/inbox-queries";
import { liveKey } from "@/ledger/queries/live-key";
import {
  refreshLogHeads,
  refreshShownLogHeads,
} from "@/ledger/queries/log-queries";

const WAIT_MS = 25_000;
const NEXT_WATCH_MS = 250;
const RETRY_MS = 5000;

const deferredInbox = new WeakSet<QueryClient>();

export const refreshInbox = (client: QueryClient) => {
  const pending = () => client.isMutating({ mutationKey: inboxKeys.all }) > 0;
  if (!pending()) {
    client.invalidateQueries({ queryKey: inboxKeys.all });
  } else if (!deferredInbox.has(client)) {
    deferredInbox.add(client);
    const unsubscribe = client.getMutationCache().subscribe(() => {
      if (!pending()) {
        unsubscribe();
        deferredInbox.delete(client);
        client.invalidateQueries({ queryKey: inboxKeys.all });
      }
    });
  }
};

export const liveOptions = () =>
  queryOptions({
    queryKey: liveKey,
    queryFn: async ({ client }) => {
      const seen = client.getQueryData<number>(liveKey);
      const { seq } = await ledger("events.watch", {
        afterSeq: seen ?? 0,
        waitMs: seen === undefined ? 0 : WAIT_MS,
      });
      refreshLogHeads(client, seq);
      if (seen !== undefined && seq > seen) {
        client.invalidateQueries({ queryKey: chainKeys.all });
        refreshInbox(client);
      }
      return seq;
    },
    enabled: !showsSampleData,
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    refetchOnWindowFocus: false,
    refetchIntervalInBackground: true,
    refetchInterval: (query) =>
      query.state.status === "error" ? RETRY_MS : NEXT_WATCH_MS,
    meta: { inlineErrors: true },
  });

const catchUp = (client: QueryClient) => {
  refreshShownLogHeads(client);
  client.refetchQueries({ queryKey: liveKey });
};

export const useLedgerLive = () => {
  const client = useQueryClient();
  useEffect(
    () =>
      focusManager.subscribe((focused) => {
        if (focused && !showsSampleData) {
          catchUp(client);
        }
      }),
    [client]
  );
  return useQuery(liveOptions());
};
