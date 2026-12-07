import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import type { Provider } from "@/ledger/features/onboarding/providers";
import { RecordForm } from "@/ledger/features/onboarding/record-form";
import type { Relay } from "@/ledger/features/onboarding/relay-store";
import { StepTitle } from "@/ledger/features/onboarding/step-title";
import { useRelayTargets } from "@/ledger/features/onboarding/use-relay-targets";
import { targetsOptions } from "@/ledger/queries/target-queries";

const INLINE = { inlineErrors: true } as const;

const retryOf = (query: UseQueryResult) =>
  query.isError ? () => query.refetch() : undefined;

const useTargets = (sourceId: string | undefined, refetchOnFocus = false) =>
  useQuery({
    ...targetsOptions(sourceId ?? ""),
    enabled: sourceId !== undefined,
    meta: INLINE,
    ...(refetchOnFocus ? { refetchOnWindowFocus: "always" as const } : {}),
  });

export function RecordStep({ relay }: { readonly relay: Relay }) {
  const targets = useRelayTargets(relay);
  const channels = useTargets(targets.slack);
  const repos = useTargets(targets.github, true);
  const teams = useTargets(targets.linear);
  const retry: Partial<Record<Provider, () => void>> = {
    slack: retryOf(channels),
    github: retryOf(repos),
    linear: retryOf(teams),
  };
  return (
    <>
      <StepTitle>What to record</StepTitle>
      <RecordForm
        channels={channels.data}
        relay={relay}
        repos={repos.data}
        retry={retry}
        targets={targets}
        teams={teams.data}
      />
    </>
  );
}
