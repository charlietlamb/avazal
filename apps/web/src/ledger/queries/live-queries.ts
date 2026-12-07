import { queryOptions, useQuery } from "@tanstack/react-query";
import { ledger, showsSampleData } from "@/ledger/api/ledger";
import { chainKeys } from "@/ledger/queries/chain-queries";
import { inboxKeys } from "@/ledger/queries/inbox-queries";
import { refreshLogHeads } from "@/ledger/queries/log-queries";

const WAIT_MS = 25_000;
const NEXT_WATCH_MS = 250;
const RETRY_MS = 5000;

const liveKey = ["ledger", "live"] as const;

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
        if (client.isMutating({ mutationKey: inboxKeys.all }) === 0) {
          client.invalidateQueries({ queryKey: inboxKeys.all });
        }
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

export const useLedgerLive = () => useQuery(liveOptions());
