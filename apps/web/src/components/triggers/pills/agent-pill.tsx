import type { useRender } from "@base-ui/react/use-render";
import { ChipPill } from "@/components/pills/chip-pill";
import { AgentIcon, agentName } from "@/components/triggers/pills/agent-icon";
import type { ShownAgent } from "@/triggers/shown-agent";

export function AgentPill({
  harness,
  ...props
}: useRender.ComponentProps<"span"> & {
  readonly chevron?: boolean;
  readonly harness: ShownAgent;
}) {
  return (
    <ChipPill lead={<AgentIcon harness={harness} size={12} />} {...props}>
      {agentName(harness)}
    </ChipPill>
  );
}
