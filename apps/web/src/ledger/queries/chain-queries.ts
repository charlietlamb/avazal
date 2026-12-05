import { queryOptions } from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";

type ChainsInput = PendingInput<"chains.list">;

const chainKeys = {
  all: ["ledger", "chains"] as const,
  list: (input: ChainsInput) => [...chainKeys.all, "list", input] as const,
  detail: (id: string) => [...chainKeys.all, "detail", id] as const,
};

export const chainsOptions = (input: ChainsInput = {}) =>
  queryOptions({
    queryKey: chainKeys.list(input),
    queryFn: () => sample("chains.list", input),
  });

export const chainOptions = (id: string) =>
  queryOptions({
    queryKey: chainKeys.detail(id),
    queryFn: () => sample("chains.get", { id }),
  });
