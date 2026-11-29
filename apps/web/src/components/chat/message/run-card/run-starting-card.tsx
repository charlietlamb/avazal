import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import { agentOptions, choiceOf } from "@/agents/composer/agent-choices";
import { RunStatus } from "@/components/agents/run-status";
import { RunCardBody } from "@/components/chat/message/run-card/run-card-body";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";

export function RunStartingCard({
  pick,
  since,
}: {
  readonly pick: AgentPick;
  readonly since: Date;
}) {
  const choice = useQuery({
    ...credentialsQuery(),
    select: (credentials) => {
      const option = agentOptions(credentials).find(
        (candidate) => candidate.id === pick.connectionId
      );
      return option === undefined ? undefined : choiceOf(option, pick.targetId);
    },
  }).data;
  if (choice === undefined) {
    return null;
  }
  return (
    <RunCardFrame
      actions={
        <span
          aria-disabled="true"
          className={buttonVariants({ variant: "soft", size: "compact-xs" })}
        >
          Open run
        </span>
      }
      data-run-starting=""
      harness={choice.harness}
      status={
        <RunStatus
          className="ml-auto"
          from={since}
          settled="duration"
          settledAt={since}
          state="queued"
        />
      }
      target={choice.target}
    >
      <RunCardBody transcript={undefined} />
    </RunCardFrame>
  );
}
