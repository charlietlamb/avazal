import { type UseQueryResult, useQuery } from "@tanstack/react-query";
import type { Provider } from "@/ledger/features/onboarding/providers";
import { RecordForm } from "@/ledger/features/onboarding/record-form";
import type { Relay } from "@/ledger/features/onboarding/relay-store";
import { StepTitle } from "@/ledger/features/onboarding/step-title";
import { useRelayTargets } from "@/ledger/features/onboarding/use-relay-targets";
import { githubReposOptions } from "@/ledger/queries/github-queries";
import { linearTeamsOptions } from "@/ledger/queries/linear-queries";
import { slackChannelsOptions } from "@/ledger/queries/slack-queries";

const INLINE = { inlineErrors: true } as const;

const retryOf = (query: UseQueryResult) =>
  query.isError ? () => query.refetch() : undefined;

export function RecordStep({ relay }: { readonly relay: Relay }) {
  const targets = useRelayTargets(relay);
  const channels = useQuery({
    ...slackChannelsOptions(targets.slack ?? ""),
    enabled: targets.slack !== undefined,
    meta: INLINE,
  });
  const repos = useQuery({
    ...githubReposOptions(targets.github ?? ""),
    enabled: targets.github !== undefined,
    meta: INLINE,
    refetchOnWindowFocus: "always",
  });
  const teams = useQuery({
    ...linearTeamsOptions(targets.linear ?? ""),
    enabled: targets.linear !== undefined,
    meta: INLINE,
  });
  const retry: Partial<Record<Provider, () => void>> = {
    slack: retryOf(channels),
    github: retryOf(repos),
    linear: retryOf(teams),
  };
  return (
    <>
      <StepTitle>What to record</StepTitle>
      <RecordForm
        channels={channels.data?.items}
        relay={relay}
        repos={repos.data?.items}
        retry={retry}
        targets={targets}
        teams={teams.data?.items}
      />
    </>
  );
}
