import { queryOptions } from "@tanstack/react-query";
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

const refOf = (id: string) => (id.startsWith("wrk_") ? id : `linear:${id}`);

export const chainsOptions = () =>
  queryOptions({
    queryKey: chainKeys.list(),
    queryFn: async () => {
      const [work, members] = await Promise.all([
        ledger("work.list", { limit: MAX_CHAINS }),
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
    queryFn: async () => {
      const [work, members] = await Promise.all([
        ledger("work.get", { ref: refOf(id), format: "detailed" }),
        ledger("members.list", {}),
      ]);
      return composeChain(work, members);
    },
  });
