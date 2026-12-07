import { useQuery } from "@tanstack/react-query";
import {
  PROVIDERS,
  type Provider,
} from "@/ledger/features/onboarding/providers";
import { holdsConnection } from "@/ledger/features/sources/connection-state";
import { connectsViaOauth } from "@/ledger/features/sources/use-connect";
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
    manager && connectsViaOauth(catalog, kind);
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
