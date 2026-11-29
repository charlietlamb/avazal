import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Logo } from "@avazal/ui/components/brand/logo";
import type { useRender } from "@base-ui/react/use-render";
import { AgentMark } from "@/components/agents/agent-mark";
import { ChipPill } from "@/components/pills/chip-pill";
import type { ShownAgent } from "@/triggers/shown-agent";

const leadOf = (harness: ShownAgent) => {
  switch (harness) {
    case null:
      return null;
    case "avazal":
      return <Logo aria-hidden className="size-3 text-ink" />;
    default:
      return <AgentMark harness={harness} size={12} />;
  }
};

const nameOf = (harness: ShownAgent) => {
  switch (harness) {
    case null:
      return "Pick an agent";
    case "avazal":
      return "Avazal";
    default:
      return HARNESS_INFO[harness].name;
  }
};

export function AgentPill({
  harness,
  ...props
}: useRender.ComponentProps<"span"> & {
  readonly chevron?: boolean;
  readonly harness: ShownAgent;
}) {
  return (
    <ChipPill lead={leadOf(harness)} {...props}>
      {nameOf(harness)}
    </ChipPill>
  );
}
