import { queryOptions } from "@tanstack/react-query";
import { INLINE_ERRORS } from "@/errors/error-policy";
import type { ChainState } from "@/ledger/api/contract/chain";
import { ledger } from "@/ledger/api/ledger";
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

export interface ChainsFilter {
  readonly board?: ChainState;
  readonly from?: string;
  readonly person?: string;
}

const refOf = (id: string) => (id.startsWith("wrk_") ? id : `linear:${id}`);

export const chainsOptions = (filter: ChainsFilter = {}) =>
  queryOptions({
    queryKey: [...chainKeys.list(), filter],
    queryFn: async () => {
      const [work, members] = await Promise.all([
        ledger("work.list", { ...filter, limit: MAX_CHAINS }),
        ledger("members.list", {}),
      ]);
      return {
        items: work.items.map((item) => composeChainSummary(item, members)),
      };
    },
  });

export const chainOptions = (id: string) =>
  queryOptions({
    queryKey: chainKeys.detail(id),
    meta: INLINE_ERRORS,
    queryFn: async () => {
      const [work, members] = await Promise.all([
        ledger("work.get", { ref: refOf(id), format: "detailed" }),
        ledger("members.list", {}),
      ]);
      return composeChain(work, members);
    },
  });
