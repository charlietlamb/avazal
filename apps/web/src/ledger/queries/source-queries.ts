import type { GithubScope } from "@avazal/ledger/schema/github-scope";
import {
  mutationOptions,
  queryOptions,
  skipToken,
} from "@tanstack/react-query";
import { Data } from "effect";
import type { ServerInput } from "@/ledger/api/contract/server-operations";
import type { NewSource } from "@/ledger/api/contract/source";
import { ledger } from "@/ledger/api/ledger";
import { onDevice } from "@/ledger/lib/on-device";
import { isConnectUrl } from "@/ledger/lib/safe-url";

class UnexpectedConnectUrl extends Data.TaggedError("UnexpectedConnectUrl")<{
  readonly message: string;
}> {}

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
    queryFn: () => ledger("sources.list", {}),
    ...onDevice(0),
  });

export const sourceCatalogOptions = () =>
  queryOptions({
    queryKey: sourceKeys.catalog(),
    queryFn: () => ledger("sources.catalog", {}),
    ...onDevice(Number.POSITIVE_INFINITY),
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

export const removeSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "remove"],
    mutationFn: (id: string) => ledger("sources.remove", { id }),
  });

export const enableSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "enable"],
    mutationFn: (id: string) => ledger("sources.update", { id, enabled: true }),
  });

export const connectSource = async (input: ServerInput<"sources.connect">) => {
  const connecting = await ledger("sources.connect", input);
  if (!isConnectUrl(connecting.url)) {
    throw new UnexpectedConnectUrl({ message: "Unexpected sign-in address" });
  }
  return connecting;
};

export const connectSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "connect"],
    mutationFn: connectSource,
  });

export const disconnectSourceMutation = () =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "disconnect"],
    mutationFn: (input: ServerInput<"sources.disconnect">) =>
      ledger("sources.disconnect", input),
  });

export const githubScopeMutation = (id: string) =>
  mutationOptions({
    mutationKey: [...sourceKeys.all, "scope", id],
    mutationFn: (scope: GithubScope) => ledger("sources.update", { id, scope }),
  });
