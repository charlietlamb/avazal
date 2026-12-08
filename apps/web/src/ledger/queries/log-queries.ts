import {
  hashKey,
  infiniteQueryOptions,
  type Query,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { EventView } from "@/ledger/api/contract/event";
import type { LogFilters, LogPage } from "@/ledger/api/contract/log";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import { KEEP_ON_DEVICE_MS } from "@/ledger/lib/on-device";
import { chainsBySubject } from "@/ledger/queries/event-chains";
import { peopleById } from "@/ledger/queries/log-people";
import { type LogPages, mergeLogHead } from "@/ledger/queries/merge-log-head";
import { toEventView } from "@/ledger/queries/to-event-view";

const FIRST_PAGE_SIZE = 25;
const NEXT_PAGE_SIZE = 100;
const PERSISTED_PAGES = 2;
const DETAIL_STALE_MS = 60_000;

const logKeys = {
  all: ["ledger", "log"] as const,
  searches: () => [...logKeys.all, "search"] as const,
  search: (filters: LogFilters) => [...logKeys.searches(), filters] as const,
  event: (id: string) => [...logKeys.all, "event", id] as const,
};

const logPage = async (
  client: QueryClient,
  filters: LogFilters,
  cursor?: string
): Promise<LogPage> => {
  const [page, people] = await Promise.all([
    ledger("events.search", {
      ...filters,
      format: "preview",
      cursor,
      limit: cursor ? NEXT_PAGE_SIZE : FIRST_PAGE_SIZE,
    }),
    peopleById(client),
  ]);
  const chains = chainsBySubject(page.works);
  return {
    items: page.items.map((event) => toEventView(event, people, chains)),
    nextCursor: page.nextCursor,
    asOfSeq: page.asOfSeq,
  };
};

export const logEventsOptions = (filters: LogFilters) =>
  infiniteQueryOptions({
    queryKey: logKeys.search(filters),
    queryFn: ({ pageParam, client }) =>
      logPage(client, filters, pageParam || undefined),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: filters.query === undefined ? KEEP_ON_DEVICE_MS : undefined,
    meta: { inlineErrors: true, persistPages: PERSISTED_PAGES },
  });

const refreshing = new Map<string, Promise<void>>();

const fetchHead = async (client: QueryClient, filters: LogFilters) => {
  const queryKey = logKeys.search(filters);
  const head = await logPage(client, filters);
  if (client.getQueryState(queryKey)?.fetchStatus === "fetching") {
    return;
  }
  client.setQueryData<LogPages>(queryKey, (data) => {
    const merged = mergeLogHead(data, head);
    return merged === "gap" ? { pages: [head], pageParams: [""] } : merged;
  });
};

const refreshHead = (client: QueryClient, filters: LogFilters) => {
  const key = hashKey(logKeys.search(filters));
  const running =
    refreshing.get(key) ??
    fetchHead(client, filters).finally(() => refreshing.delete(key));
  refreshing.set(key, running);
  return running;
};

const headSeq = (query: Query) =>
  (query.state.data as LogPages | undefined)?.pages[0]?.asOfSeq;

const refreshHeads = (client: QueryClient, stale: (query: Query) => boolean) =>
  Promise.allSettled(
    client
      .getQueryCache()
      .findAll({
        queryKey: logKeys.searches(),
        fetchStatus: "idle",
        predicate: (query) => headSeq(query) !== undefined && stale(query),
      })
      .map((query) => query.queryKey[3] as LogFilters)
      .filter((filters) => filters.query === undefined)
      .map((filters) => refreshHead(client, filters))
  );

export const refreshLogHeads = (client: QueryClient, seq: number) =>
  refreshHeads(client, (query) => (headSeq(query) ?? seq) < seq);

export const refreshShownLogHeads = (client: QueryClient) =>
  refreshHeads(client, (query) => query.isActive());

export const refreshLogHead = (client: QueryClient, filters: LogFilters) =>
  client.getQueryData(logKeys.search(filters)) === undefined
    ? undefined
    : refreshHead(client, filters).catch(() => undefined);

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
