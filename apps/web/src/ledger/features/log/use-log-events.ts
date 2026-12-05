import {
  type InfiniteData,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { Page } from "@/ledger/api/contract/pending-operations";
import type { Source, SourceSummary } from "@/ledger/api/contract/source";
import { groupEvents } from "@/ledger/features/log/group-events";
import {
  type LogSearch,
  toEventsInput,
} from "@/ledger/features/log/log-search";
import { eventsSearchOptions } from "@/ledger/queries/event-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";

const UNKNOWN_SOURCE: SourceSummary = {
  id: "unknown",
  kind: "webhook",
  name: "Webhook",
};

const selectItems = (data: InfiniteData<Page<EventView>, string | undefined>) =>
  groupEvents(data.pages.flatMap((page) => page.items));

const selectSourceMap = (data: { readonly items: readonly Source[] }) =>
  new Map<string, SourceSummary>(
    data.items.map((source) => [source.id, source])
  );

export function useLogItems(search: LogSearch) {
  return useSuspenseInfiniteQuery({
    ...eventsSearchOptions(toEventsInput(search)),
    select: selectItems,
  });
}

export function useSourceOf() {
  const sources = useSuspenseQuery({
    ...sourcesOptions(),
    select: selectSourceMap,
  }).data;
  return (id: string) => sources.get(id) ?? UNKNOWN_SOURCE;
}
