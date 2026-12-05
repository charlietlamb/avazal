import {
  useInfiniteQuery,
  useQuery,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { Source, SourceSummary } from "@/ledger/api/contract/source";
import { showsSampleData } from "@/ledger/api/ledger";
import { sourceOfEvent } from "@/ledger/features/log/event-source";
import { groupByChain, groupEvents } from "@/ledger/features/log/group-events";
import {
  useLogRequest,
  useLogSearch,
} from "@/ledger/features/log/use-log-search";
import { logEventsOptions, logTailOptions } from "@/ledger/queries/log-queries";
import type { LogPages } from "@/ledger/queries/merge-log-tail";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export type LogLiveState = "live" | "paused" | "offline";

const selectItems = (data: LogPages) =>
  groupEvents(data.pages.flatMap((page) => page.items));

const selectChainItems = (data: LogPages) =>
  groupByChain(data.pages.flatMap((page) => page.items));

const selectAsOfSeq = (data: LogPages) => data.pages[0]?.asOfSeq;

const selectSourceMap = (data: { readonly items: readonly Source[] }) =>
  new Map<string, SourceSummary>(
    data.items.map((source) => [source.id, source])
  );

export function useLogItems() {
  const { search } = useLogSearch();
  return useSuspenseInfiniteQuery({
    ...logEventsOptions(useLogRequest()),
    select: search.view === "chains" ? selectChainItems : selectItems,
  });
}

export function useSourceOf() {
  const { data: sources } = useQuery({
    ...sourcesOptions(),
    enabled: showsSampleData,
    select: selectSourceMap,
  });
  return (event: Pick<EventView, "sourceId" | "type">) =>
    sources?.get(event.sourceId) ?? sourceOfEvent(event);
}

export function useLogLiveState(): LogLiveState {
  const filters = useLogRequest();
  const { data: asOfSeq } = useInfiniteQuery({
    ...logEventsOptions(filters),
    select: selectAsOfSeq,
  });
  const searching = filters.query !== undefined;
  const tail = useQuery(
    logTailOptions(filters, searching ? undefined : asOfSeq)
  );
  if (searching) {
    return "paused";
  }
  return tail.isError ? "offline" : "live";
}
