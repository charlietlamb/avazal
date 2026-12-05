import { queryOptions } from "@tanstack/react-query";
import type { InputOf } from "@/ledger/api/contract/operations";
import { ledger } from "@/ledger/api/ledger";

type ChainsInput = InputOf<"chains.list">;

const chainKeys = {
  all: ["ledger", "chains"] as const,
  list: (input: ChainsInput) => [...chainKeys.all, "list", input] as const,
  detail: (id: string) => [...chainKeys.all, "detail", id] as const,
};

export const chainsOptions = (input: ChainsInput = {}) =>
  queryOptions({
    queryKey: chainKeys.list(input),
    queryFn: () => ledger("chains.list", input),
  });

export const chainOptions = (id: string) =>
  queryOptions({
    queryKey: chainKeys.detail(id),
    queryFn: () => ledger("chains.get", { id }),
  });
