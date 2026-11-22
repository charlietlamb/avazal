import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import type { useRender } from "@base-ui/react/use-render";
import { AgentMark } from "@/components/agents/agent-mark";
import { ChipPill } from "@/components/pills/chip-pill";

export function AgentPill({
  harness,
  ...props
}: useRender.ComponentProps<"span"> & {
  readonly chevron?: boolean;
  readonly harness: HarnessId | null;
}) {
  return (
    <ChipPill
      lead={
        harness === null ? null : (
          <AgentMark className="size-3 rounded-[3px]" harness={harness} />
        )
      }
      {...props}
    >
      {harness === null ? "Pick an agent" : HARNESS_INFO[harness].name}
    </ChipPill>
  );
}
