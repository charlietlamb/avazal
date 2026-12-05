import { infiniteQueryOptions } from "@tanstack/react-query";
import type { EventsSearchInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";

const PAGE_SIZE = 100;

const eventKeys = {
  all: ["ledger", "events"] as const,
  search: (input: EventsSearchInput) =>
    [...eventKeys.all, "search", input] as const,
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
