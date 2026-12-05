import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { EventsSearchInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";

const PAGE_SIZE = 100;

const eventKeys = {
  all: ["ledger", "events"] as const,
  search: (input: EventsSearchInput) =>
    [...eventKeys.all, "search", input] as const,
  detail: (id: string) => [...eventKeys.all, "detail", id] as const,
};

export const eventsSearchOptions = (input: EventsSearchInput) =>
  infiniteQueryOptions({
    queryKey: eventKeys.search(input),
    queryFn: ({ pageParam }) =>
      sample("events.search", {
        ...input,
        cursor: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const eventOptions = (id: string, listed?: EventView) =>
  queryOptions({
    queryKey: eventKeys.detail(id),
    queryFn: () => sample("events.get", { id }),
    initialData: listed,
  });
