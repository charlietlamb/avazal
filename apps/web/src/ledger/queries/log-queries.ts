import {
  infiniteQueryOptions,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { LogFilters, LogPage } from "@/ledger/api/contract/log";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import { chainsBySubject } from "@/ledger/queries/event-chains";
import { peopleById } from "@/ledger/queries/log-people";
import { type LogPages, mergeLogTail } from "@/ledger/queries/merge-log-tail";
import { toEventView } from "@/ledger/queries/to-event-view";

const FIRST_PAGE = 50;
const NEXT_PAGE = 100;
const PERSISTED_PAGES = 2;
const KEEP_ON_DEVICE_MS = 24 * 60 * 60_000;
const DETAIL_STALE_MS = 60_000;
const TAIL_LIMIT = 100;
const TAIL_INTERVAL_MS = 3000;

const logKeys = {
  all: ["ledger", "log"] as const,
  search: (filters: LogFilters) => [...logKeys.all, "search", filters] as const,
  tail: (filters: LogFilters) => [...logKeys.all, "tail", filters] as const,
  event: (id: string) => [...logKeys.all, "event", id] as const,
};

export const logEventsOptions = (filters: LogFilters) =>
  infiniteQueryOptions({
    queryKey: logKeys.search(filters),
    queryFn: async ({ pageParam, client }): Promise<LogPage> => {
      const [page, people] = await Promise.all([
        ledger("events.search", {
          ...filters,
          format: "preview",
          cursor: pageParam || undefined,
          limit: pageParam ? NEXT_PAGE : FIRST_PAGE,
        }),
        peopleById(client),
      ]);
      const chains = chainsBySubject(page.works);
      return {
        items: page.items.map((event) => toEventView(event, people, chains)),
        nextCursor: page.nextCursor,
        asOfSeq: page.asOfSeq,
      };
    },
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: filters.query === undefined ? KEEP_ON_DEVICE_MS : undefined,
    meta: { inlineErrors: true, persistPages: PERSISTED_PAGES },
  });

export const logTailOptions = (
  filters: LogFilters,
  afterSeq: number | undefined
) =>
  queryOptions({
    queryKey: logKeys.tail(filters),
    queryFn:
      afterSeq === undefined
        ? skipToken
        : async ({ client }) => {
            const [tail, people] = await Promise.all([
              ledger("events.tail", {
                afterSeq,
                limit: TAIL_LIMIT,
                format: "preview",
                person: filters.person,
                sourceKind: filters.sourceKind,
              }),
              peopleById(client),
            ]);
            const chains = chainsBySubject(tail.works);
            client.setQueryData<LogPages>(logKeys.search(filters), (data) =>
              mergeLogTail(
                data,
                {
                  items: tail.items.map((event) =>
                    toEventView(event, people, chains)
                  ),
                  nextSeq: tail.nextSeq,
                },
                filters
              )
            );
            return tail.nextSeq;
          },
    refetchInterval: TAIL_INTERVAL_MS,
    meta: { inlineErrors: true },
  });

export const subjectEventOptions = (subject: string) =>
  queryOptions({
    queryKey: [...logKeys.all, "subject", subject] as const,
    queryFn: async ({ client }) => {
      const [page, people] = await Promise.all([
        ledger("events.search", { subject, limit: 1, format: "detailed" }),
        peopleById(client),
      ]);
      const [first] = page.items;
      return first === undefined ? null : toEventView(first, people);
    },
    staleTime: 60_000,
  });

export const eventOptions = (id: string, listed?: EventView) =>
  queryOptions({
    queryKey: logKeys.event(id),
    meta: UNAVAILABLE_INLINE,
    queryFn: async ({ client }) =>
      toEventView(
        await ledger("events.get", { id, format: "detailed" }),
        await peopleById(client)
      ),
    initialData: listed,
    initialDataUpdatedAt: 0,
    staleTime: DETAIL_STALE_MS,
  });
