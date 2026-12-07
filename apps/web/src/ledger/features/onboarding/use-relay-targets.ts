import { useQuery } from "@tanstack/react-query";
import { isActiveInstallation } from "@/ledger/api/contract/github";
import { isActiveLinear } from "@/ledger/api/contract/linear";
import type { Provider } from "@/ledger/features/onboarding/providers";
import {
  isConnected,
  type Relay,
} from "@/ledger/features/onboarding/relay-store";
import { githubStatusOptions } from "@/ledger/queries/github-queries";
import { linearStatusOptions } from "@/ledger/queries/linear-queries";
import { sourcesOptions } from "@/ledger/queries/source-queries";

export type RelayTargets = Partial<Record<Provider, string>>;

export function useRelayTargets(relay: Relay): RelayTargets {
  const sources = useQuery(sourcesOptions());
  const github = useQuery(githubStatusOptions());
  const linear = useQuery(linearStatusOptions());
  const fallback: RelayTargets = {
    slack: sources.data?.items.find(({ kind }) => kind === "slack")?.id,
    github: github.data?.connections.find(isActiveInstallation)?.installationId,
    linear: linear.data?.connections.find(isActiveLinear)?.organizationId,
  };
  return Object.fromEntries(
    relay.steps
      .filter((step) => isConnected(step.outcome))
      .map((step) => [step.kind, step.id ?? fallback[step.kind]])
      .filter(([, id]) => id !== undefined)
  );
}
