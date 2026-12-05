import {
  mutationOptions,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import type { PendingInput } from "@/ledger/api/contract/pending-operations";
import { sample } from "@/ledger/api/ledger";

const REVEALED_SECRET_GC_MS = 5 * 60_000;

export const sourceKeys = {
  all: ["ledger", "sources"] as const,
  list: () => [...sourceKeys.all, "list"] as const,
  catalog: () => [...sourceKeys.all, "catalog"] as const,
  secret: (id: string) => [...sourceKeys.all, "secret", id] as const,
  detail: (id: string) => [...sourceKeys.all, "detail", id] as const,
  deliveries: (id: string) => [...sourceKeys.all, "deliveries", id] as const,
};

export const sourcesOptions = () =>
  queryOptions({
    queryKey: sourceKeys.list(),
    queryFn: () => sample("sources.list", {}),
  });

export const sourceCatalogOptions = () =>
  queryOptions({
    queryKey: sourceKeys.catalog(),
    queryFn: () => sample("sources.catalog", {}),
    staleTime: Number.POSITIVE_INFINITY,
  });

export const sourceOptions = (id: string) =>
  queryOptions({
    queryKey: sourceKeys.detail(id),
    queryFn: () => sample("sources.get", { id }),
  });

export const revealedSecretOptions = (id: string) =>
  queryOptions<string>({
    queryKey: sourceKeys.secret(id),
    queryFn: skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: REVEALED_SECRET_GC_MS,
  });

export const deliveriesOptions = (sourceId: string) =>
  queryOptions({
    queryKey: sourceKeys.deliveries(sourceId),
    queryFn: () => sample("deliveries.list", { sourceId }),
  });

export const createSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "create"],
    mutationFn: (input: PendingInput<"sources.create">) =>
      sample("sources.create", input),
  });

export const rotateSecretMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "rotate"],
    mutationFn: (id: string) => sample("sources.rotateSecret", { id }),
  });
