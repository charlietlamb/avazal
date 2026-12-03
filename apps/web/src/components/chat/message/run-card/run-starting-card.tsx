import type { AgentPick } from "@avazal/schema/agents/runs/run";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery } from "@/agents/agents-queries";
import { agentOptions, choiceOf } from "@/agents/composer/agent-choices";
import { RunStatus } from "@/components/agents/run-status";
import { RunCardFrame } from "@/components/chat/message/run-card/run-card-frame";
import { RunCardLine } from "@/components/chat/message/run-card/run-card-line";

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
      data-run-starting=""
      harness={choice.harness}
      line={<RunCardLine state="queued" transcript={undefined} />}
      status={
        <RunStatus
          from={since}
          settled="duration"
          settledAt={since}
          state="queued"
        />
      }
      target={choice.target}
    />
  );
}
