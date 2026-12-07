import { toast } from "@avazal/ui/components/toast/show-toast";
import { useForm, useStore } from "@tanstack/react-form";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { Target } from "@/ledger/api/contract/source";
import { busiestChannels } from "@/ledger/features/onboarding/busiest-channels";
import { EnterButton } from "@/ledger/features/onboarding/enter-button";
import { GitHubRecordRow } from "@/ledger/features/onboarding/github-record-row";
import { LinearRecordRow } from "@/ledger/features/onboarding/linear-record-row";
import {
  PROVIDERS,
  type Provider,
} from "@/ledger/features/onboarding/providers";
import { RecordRow } from "@/ledger/features/onboarding/record-row";
import {
  finishRelay,
  isConnected,
  type Relay,
} from "@/ledger/features/onboarding/relay-store";
import { SlackRecordRow } from "@/ledger/features/onboarding/slack-record-row";
import { StepFooter } from "@/ledger/features/onboarding/step-footer";
import type { RelayTargets } from "@/ledger/features/onboarding/use-relay-targets";
import { setTargetsMutation } from "@/ledger/queries/target-queries";

const LEDGER_KEY = ["ledger"] as const;

const save = (
  queryClient: QueryClient,
  id: string | undefined,
  value: readonly string[] | undefined
) =>
  id === undefined || value === undefined
    ? undefined
    : queryClient
        .getMutationCache()
        .build(queryClient, setTargetsMutation(id))
        .execute(value);

const idsOf = (targets?: readonly Target[]) => targets?.map(({ id }) => id);

export function RecordForm({
  relay,
  targets,
  channels,
  repos,
  teams,
  retry,
}: {
  readonly relay: Relay;
  readonly retry: Partial<Record<Provider, () => void>>;
  readonly targets: RelayTargets;
  readonly channels?: readonly Target[];
  readonly repos?: readonly Target[];
  readonly teams?: readonly Target[];
}) {
  const queryClient = useQueryClient();
  const form = useForm({
    defaultValues: { channels: undefined as readonly string[] | undefined },
    onSubmit: ({ value }) => {
      const picks: Record<Provider, readonly string[] | undefined> = {
        slack: channels && (value.channels ?? busiestChannels(channels)),
        github: idsOf(repos),
        linear: idsOf(teams),
      };
      return Promise.all(
        PROVIDERS.map((kind) => save(queryClient, targets[kind], picks[kind]))
      )
        .then(() => queryClient.invalidateQueries({ queryKey: LEDGER_KEY }))
        .then(finishRelay, () =>
          toast.error({
            id: "onboarding-record",
            title: "Couldn’t save. Try again.",
          })
        );
    },
  });
  const submitting = useStore(form.store, (state) => state.isSubmitting);
  const loaded = {
    slack: channels !== undefined,
    github: repos !== undefined,
    linear: teams !== undefined,
  };
  const recorded = relay.steps.filter(
    (step) => isConnected(step.outcome) && targets[step.kind] !== undefined
  );
  const waiting = relay.steps.some(
    (step) => step.kind === "github" && step.outcome === "approval"
  );
  const rowOf = (kind: Provider) => {
    const onRetry = retry[kind];
    return onRetry === undefined ? (
      rows[kind]
    ) : (
      <RecordRow key={kind} kind={kind} onRetry={onRetry} />
    );
  };
  const rows: Record<Provider, ReactNode> = {
    slack: (
      <form.Field key="slack" name="channels">
        {(field) => (
          <SlackRecordRow
            channels={channels}
            chosen={field.state.value ?? busiestChannels(channels ?? [])}
            onChange={field.handleChange}
          />
        )}
      </form.Field>
    ),
    github: (
      <GitHubRecordRow key="github" repos={repos} sourceId={targets.github} />
    ),
    linear: <LinearRecordRow key="linear" teams={teams} />,
  };
  return (
    <>
      <div className="flex flex-col px-8 pb-2">
        {relay.steps.map((step) => {
          if (recorded.includes(step)) {
            return rowOf(step.kind);
          }
          return step.kind === "github" && waiting ? (
            <GitHubRecordRow key="github" waiting />
          ) : null;
        })}
      </div>
      <StepFooter
        actions={
          <EnterButton
            disabled={
              submitting ||
              !recorded.every(
                (step) => loaded[step.kind] || retry[step.kind] !== undefined
              )
            }
            onClick={() => {
              if (!form.state.isSubmitting) {
                form.handleSubmit();
              }
            }}
          >
            Start recording
          </EnterButton>
        }
      />
    </>
  );
}
