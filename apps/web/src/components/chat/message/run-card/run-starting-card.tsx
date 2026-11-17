import type { RunSelection as AgentPick } from "@avazal/schema/agents/run-selection";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { useQuery } from "@tanstack/react-query";
import { credentialsQuery, devicesQuery } from "@/agents/agents-queries";
import {
  agentOptions,
  selectedChoice,
  selectionId,
} from "@/agents/composer/agent-choices";
import { deviceOptions } from "@/agents/composer/device-options";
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
  const credentials = useQuery(credentialsQuery());
  const devices = useQuery(devicesQuery());
  const options = [
    ...agentOptions(credentials.data ?? []),
    ...deviceOptions(devices.data ?? [], undefined),
  ];
  const choice = selectedChoice(
    options.filter((option) => option.id === selectionId(pick)),
    [pick]
  );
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
