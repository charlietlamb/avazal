import { queryOptions } from "@tanstack/react-query";
import type { ChainState } from "@/ledger/api/contract/chain";
import type { ServerOutput } from "@/ledger/api/contract/server-operations";
import { ledger } from "@/ledger/api/ledger";
import { UNAVAILABLE_INLINE } from "@/ledger/api/ledger-error";
import {
  composeChain,
  composeChainSummary,
} from "@/ledger/queries/compose-chain";

const chainKeys = {
  all: ["ledger", "chains"] as const,
  list: () => [...chainKeys.all, "list"] as const,
  detail: (id: string) => [...chainKeys.all, "detail", id] as const,
};

const MAX_CHAINS = 100;

type WorkSummary = ServerOutput<"work.list">["items"][number];

export interface ChainsFilter {
  readonly board?: ChainState;
  readonly from?: string;
  readonly person?: string;
  readonly q?: string;
}

const MAX_PAGES = 20;

const refOf = (id: string) => (id.startsWith("wrk_") ? id : `linear:${id}`);

const listWork = async (filter: ChainsFilter) => {
  const items: WorkSummary[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES && items.length < MAX_CHAINS; page += 1) {
    const result = await ledger("work.list", {
      ...filter,
      limit: MAX_CHAINS - items.length,
      ...(cursor === undefined ? {} : { cursor }),
    });
    items.push(...result.items);
    if (result.nextCursor === null) {
      break;
    }
    cursor = result.nextCursor;
  }
  return items;
};

export const chainsOptions = (filter: ChainsFilter = {}) =>
  queryOptions({
    queryKey: [...chainKeys.list(), filter],
    queryFn: async () => {
      const [work, members] = await Promise.all([
        listWork(filter),
        ledger("members.list", {}),
      ]);
      return {
        items: work.map((item) => composeChainSummary(item, members)),
      };
    },
  });

export const chainOptions = (id: string) =>
  queryOptions({
    queryKey: chainKeys.detail(id),
    meta: UNAVAILABLE_INLINE,
    queryFn: async () => {
      const [work, members] = await Promise.all([
        ledger("work.get", { ref: refOf(id), format: "detailed" }),
        ledger("members.list", {}),
      ]);
      return composeChain(work, members);
    },
  });
