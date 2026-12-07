import {
  infiniteQueryOptions,
  type QueryClient,
  queryOptions,
} from "@tanstack/react-query";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { EventView } from "@/ledger/api/contract/event";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import {
  composeChain,
  composeChainEvents,
  composeChainSummary,
} from "@/ledger/queries/compose-chain";
import { membersOptions } from "@/ledger/queries/settings-queries";

const chainKeys = {
  all: ["ledger", "chains"] as const,
  list: () => [...chainKeys.all, "list"] as const,
  pages: (filter: ChainsFilter) => [...chainKeys.all, "pages", filter] as const,
  detail: (id: string) => [...chainKeys.all, "detail", id] as const,
  earlier: (id: string, omitted: number) =>
    [...chainKeys.detail(id), "earlier", omitted] as const,
};

const PAGE_SIZE = 100;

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
  const [work, members] = await Promise.all([
    ledger("work.list", {
      ...filter,
      limit: PAGE_SIZE,
      ...(cursor === undefined ? {} : { cursor }),
    }),
    client.ensureQueryData(membersOptions()),
  ]);
  return {
    items: work.items.map((item) => composeChainSummary(item, members)),
    nextCursor: work.nextCursor,
  };
};

export const chainsOptions = () =>
  queryOptions({
    queryKey: chainKeys.list(),
    queryFn: ({ client }) => chainPage(client, {}),
  });

export const chainPagesOptions = (filter: ChainsFilter) =>
  infiniteQueryOptions({
    queryKey: chainKeys.pages(filter),
    queryFn: ({ client, pageParam }) => chainPage(client, filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

export const chainOptions = (id: string) =>
  queryOptions({
    queryKey: chainKeys.detail(id),
    meta: UNAVAILABLE_INLINE,
    queryFn: async ({ client }) => {
      const [work, members] = await Promise.all([
        ledger("work.get", { ref: refOf(id), format: "detailed" }),
        client.ensureQueryData(membersOptions()),
      ]);
      return composeChain(work, members);
    },
  });

type Members = ServerOutput<"members.list">;

const earlierEvents = async (
  id: string,
  omitted: number,
  members: Members,
  skip = 1
): Promise<EventView[]> => {
  const events = composeChainEvents(
    await ledger("work.get", { ref: refOf(id), format: "detailed", skip }),
    members
  ).slice(0, omitted + 1 - skip);
  const next = skip + events.length;
  return events.length === 0 || next > omitted
    ? events
    : [...events, ...(await earlierEvents(id, omitted, members, next))];
};

export const chainEarlierOptions = (id: string, omitted: number) =>
  queryOptions({
    queryKey: chainKeys.earlier(id, omitted),
    meta: UNAVAILABLE_INLINE,
    queryFn: async ({ client }) =>
      earlierEvents(
        id,
        omitted,
        await client.ensureQueryData(membersOptions())
      ),
  });
