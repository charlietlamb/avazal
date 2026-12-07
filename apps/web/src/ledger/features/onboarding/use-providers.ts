import { useQuery } from "@tanstack/react-query";
import { isActiveInstallation } from "@/ledger/api/contract/github";
import { isActiveLinear } from "@/ledger/api/contract/linear";
import {
  PROVIDERS,
  type Provider,
} from "@/ledger/features/onboarding/providers";
import { useGitHubSetup } from "@/ledger/features/sources/use-github-setup";
import { useLinearSetup } from "@/ledger/features/sources/use-linear-setup";
import {
  sourceCatalogOptions,
  sourcesOptions,
} from "@/ledger/queries/source-queries";

export function useProviders() {
  const { data: catalog } = useQuery(sourceCatalogOptions());
  const { data: sources } = useQuery(sourcesOptions());
  const github = useGitHubSetup();
  const linear = useLinearSetup();
  const available: Readonly<Record<Provider, boolean>> = {
    slack:
      linear.manager &&
      (catalog?.items.some(({ kind }) => kind === "slack") ?? false),
    github: github.block === undefined,
    linear: linear.available,
  };
  const connected: Readonly<Record<Provider, boolean>> = {
    slack: sources?.items.some(({ kind }) => kind === "slack") ?? false,
    github: github.connections.some(isActiveInstallation),
    linear: linear.connections.some(isActiveLinear),
  };
  return {
    manager: linear.manager,

    providers: PROVIDERS.filter((kind) => available[kind] && !connected[kind]),
  };
}
