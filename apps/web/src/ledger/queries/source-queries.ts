import {
  mutationOptions,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import type { CatalogEntry, NewSource } from "@/ledger/api/contract/source";
import { ledger, showsSampleData } from "@/ledger/api/ledger";

const REVEALED_SECRET_GC_MS = 5 * 60_000;

export const sourceKeys = {
  all: ["ledger", "sources"] as const,
  list: () => [...sourceKeys.all, "list"] as const,
  catalog: () => [...sourceKeys.all, "catalog"] as const,
  secret: (id: string) => [...sourceKeys.all, "secret", id] as const,
  detail: (id: string) => [...sourceKeys.all, "detail", id] as const,
  deliveries: (id: string) => [...sourceKeys.all, "deliveries", id] as const,
};

export async function retireGithubWebhook(id: string) {
  const updated = await ledger("sources.update", { id, retire: true });
  if (!updated.retired) {
    throw new Error("GitHub webhook retirement is not available.");
  }
  return updated;
}

export const sourcesOptions = () =>
  queryOptions({
    queryKey: sourceKeys.list(),
    queryFn: () => ledger("sources.list", {}),
  });

const CONNECTABLE: ReadonlySet<CatalogEntry["kind"]> = new Set([
  "webhook",
  "github",
  "slack",
]);

export const sourceCatalogOptions = () =>
  queryOptions({
    queryKey: sourceKeys.catalog(),
    queryFn: async () => {
      const catalog = await ledger("sources.catalog", {});
      return showsSampleData
        ? catalog
        : { items: catalog.items.filter(({ kind }) => CONNECTABLE.has(kind)) };
    },
    staleTime: Number.POSITIVE_INFINITY,
  });

export const sourceOptions = (id: string) =>
  queryOptions({
    queryKey: sourceKeys.detail(id),
    queryFn: () => ledger("sources.get", { id }),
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
    queryFn: () => ledger("deliveries.list", { sourceId }),
  });

export const createSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "create"],
    mutationFn: (input: NewSource) => ledger("sources.create", input),
  });

export const rotateSecretMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "rotate"],
    mutationFn: (id: string) => ledger("sources.rotateSecret", { id }),
  });

export const reconnectSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "reconnect"],
    mutationFn: (id: string) => ledger("sources.update", { id, enabled: true }),
  });
