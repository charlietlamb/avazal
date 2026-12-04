import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { EventsSearchInput } from "@/api/contract/operations";
import { ledger } from "@/api/ledger";

const PAGE_SIZE = 100;

export const eventKeys = {
  all: ["events"] as const,
  search: (input: EventsSearchInput) =>
    [...eventKeys.all, "search", input] as const,
  detail: (id: string) => [...eventKeys.all, "detail", id] as const,
};

export const eventsSearchOptions = (input: EventsSearchInput) =>
  infiniteQueryOptions({
    queryKey: eventKeys.search(input),
    queryFn: ({ pageParam }) =>
      ledger("events.search", {
        ...input,
        cursor: pageParam,
        limit: PAGE_SIZE,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const eventOptions = (id: string) =>
  queryOptions({
    queryKey: eventKeys.detail(id),
    queryFn: () => ledger("events.get", { id }),
  });
