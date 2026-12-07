import { useQuery } from "@tanstack/react-query";
import {
  PROVIDERS,
  type Provider,
} from "@/ledger/features/onboarding/providers";
import { holdsConnection } from "@/ledger/features/sources/connection-state";
import { useManager } from "@/ledger/features/sources/use-manager";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

export function useProviders() {
  const manager = useManager();
  const { data: catalog } = useQuery(sourceCatalogOptions());
  const { data: sources } = useQuery(sourcesOptions());
  const isAvailable = (kind: Provider) =>
    manager &&
    (catalog?.items.some((entry) => entry.kind === kind && entry.available) ??
      false);
  const isConnected = (kind: Provider) =>
    sources?.items.some(
      (source) => source.kind === kind && holdsConnection(source)
    ) ?? false;
  return {
    manager,
    providers: PROVIDERS.filter(
      (kind) => isAvailable(kind) && !isConnected(kind)
    ),
  };
}
