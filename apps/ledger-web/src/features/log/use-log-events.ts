import {
  type InfiniteData,
  useSuspenseInfiniteQuery,
  useSuspenseQuery,
} from "@tanstack/react-query";
import type { EventView } from "@/api/contract/event";
import type { Page } from "@/api/contract/operations";
import type { Source, SourceSummary } from "@/api/contract/source";
import { groupEvents } from "@/features/log/group-events";
import { type LogSearch, toEventsInput } from "@/features/log/log-search";
import { eventsSearchOptions } from "@/queries/event-queries";
import { sourcesOptions } from "@/queries/source-queries";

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

export function useSourceMap() {
  return useSuspenseQuery({ ...sourcesOptions(), select: selectSourceMap })
    .data;
}
