import {
  type InfiniteData,
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { Chain, ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import { onDevice } from "@/ledger/lib/on-device";
import {
  composeChain,
  composeChainEvents,
  composeChainSummary,
} from "@/ledger/queries/compose-chain";
import type { People } from "@/ledger/queries/compose-inbox";
import { peopleById } from "@/ledger/queries/log-people";

export const chainKeys = {
  all: ["ledger", "chains"] as const,
  list: () => [...chainKeys.all, "list"] as const,
  pages: (filter: ChainsFilter) => [...chainKeys.all, "pages", filter] as const,
  detail: (id: string) => [...chainKeys.all, "detail", id] as const,
  earlier: (id: string, leading: number, omitted: number) =>
    [...chainKeys.detail(id), "earlier", leading, omitted] as const,
};

const PAGE_SIZE = 100;
const LIST_STALE_MS = 30_000;
const PERSISTED_PAGES = 1;

export interface ChainsFilter {
  readonly board?: ChainState;
  readonly from?: string;
  readonly person?: string;
  readonly q?: string;
}

const refOf = (id: string) => (id.startsWith("wrk_") ? id : `linear:${id}`);

const chainPage = async (
  client: QueryClient,
  filter: ChainsFilter,
  cursor?: string
) => {
  const [work, people] = await Promise.all([
    ledger("work.list", {
      ...filter,
      limit: PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    }),
    peopleById(client),
  ]);
  return {
    items: work.items.map((item) => composeChainSummary(item, people)),
    nextCursor: work.nextCursor,
  };
};

export const chainsOptions = () =>
  queryOptions({
    queryKey: chainKeys.list(),
    queryFn: ({ client }) => chainPage(client, {}),
    ...onDevice(LIST_STALE_MS),
  });

export const chainPagesOptions = (filter: ChainsFilter) =>
  infiniteQueryOptions({
    queryKey: chainKeys.pages(filter),
    queryFn: ({ client, pageParam }) =>
      chainPage(client, filter, pageParam || undefined),
    initialPageParam: "",
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    ...onDevice(LIST_STALE_MS),
    ...(filter.q === undefined ? {} : { gcTime: undefined }),
    meta: { persistPages: PERSISTED_PAGES },
  });

type ChainPages = InfiniteData<Awaited<ReturnType<typeof chainPage>>>;

export const cachedChainLists = (client: QueryClient) =>
  client
    .getQueryCache()
    .findAll({ queryKey: [...chainKeys.all, "pages"] })
    .toSorted((one, two) => two.state.dataUpdatedAt - one.state.dataUpdatedAt)
    .map(
      ({ state }) =>
        (state.data as ChainPages | undefined)?.pages.flatMap(
          (page) => page.items
        ) ?? []
    );

export const chainOptions = (id: string) =>
  queryOptions({
    queryKey: chainKeys.detail(id),
    meta: UNAVAILABLE_INLINE,
    queryFn: async ({ client }) => {
      const [work, people] = await Promise.all([
        ledger("work.get", { ref: refOf(id), format: "detailed" }),
        peopleById(client),
      ]);
      return composeChain(work, people);
    },
  });

const earlierEvents = async (
  id: string,
  skip: number,
  count: number,
  people: People
): Promise<EventView[]> => {
  const events = composeChainEvents(
    await ledger("work.get", { ref: refOf(id), format: "detailed", skip }),
    people
  ).slice(0, count);
  return events.length === 0 || events.length >= count
    ? events
    : [
        ...events,
        ...(await earlierEvents(
          id,
          skip + events.length,
          count - events.length,
          people
        )),
      ];
};

export const chainEarlierOptions = ({
  id,
  leading,
  omitted,
}: Pick<Chain, "id" | "leading" | "omitted">) =>
  queryOptions({
    queryKey: chainKeys.earlier(id, leading, omitted),
    meta: UNAVAILABLE_INLINE,
    queryFn: async ({ client }) =>
      earlierEvents(id, leading, omitted, await peopleById(client)),
  });
