import { mutationOptions, queryOptions } from "@tanstack/react-query";
import type { InputOf } from "@/ledger/api/contract/operations";
import { ledger } from "@/ledger/api/ledger";

export const sourceKeys = {
  all: ["ledger", "sources"] as const,
  list: () => [...sourceKeys.all, "list"] as const,
  catalog: () => [...sourceKeys.all, "catalog"] as const,
  detail: (id: string) => [...sourceKeys.all, "detail", id] as const,
  deliveries: (id: string) => [...sourceKeys.all, "deliveries", id] as const,
};

export const sourcesOptions = () =>
  queryOptions({
    queryKey: sourceKeys.list(),
    queryFn: () => ledger("sources.list", {}),
  });

export const sourceCatalogOptions = () =>
  queryOptions({
    queryKey: sourceKeys.catalog(),
    queryFn: () => ledger("sources.catalog", {}),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const sourceOptions = (id: string) =>
  queryOptions({
    queryKey: sourceKeys.detail(id),
    queryFn: () => ledger("sources.get", { id }),
  });

export const deliveriesOptions = (sourceId: string) =>
  queryOptions({
    queryKey: sourceKeys.deliveries(sourceId),
    queryFn: () => ledger("deliveries.list", { sourceId }),
  });

export const createSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "create"],
    mutationFn: (input: InputOf<"sources.create">) =>
      ledger("sources.create", input),
  });

export const rotateSecretMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "rotate"],
    mutationFn: (id: string) => ledger("sources.rotateSecret", { id }),
  });
