import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Logo } from "@avazal/ui/components/brand/logo";
import { AgentMark } from "@/components/agents/agent-mark";
import type { ShownAgent } from "@/triggers/shown-agent";

export function AgentIcon({
  harness,
  size,
}: {
  readonly harness: ShownAgent;
  readonly size: 12 | 20;
}) {
  switch (harness) {
    case null:
      return null;
    case "avazal":
      return size === 12 ? (
        <Logo aria-hidden className="size-3 text-ink" />
      ) : (
        <span className="flex size-5 shrink-0 items-center justify-center rounded-sm bg-ink">
          <Logo aria-hidden className="size-3.5 text-panel" />
        </span>
      );
    default:
      return <AgentMark harness={harness} size={size} />;
  }
}

export const agentName = (harness: ShownAgent) => {
  switch (harness) {
    case null:
      return "Pick an agent";
    case "avazal":
      return "Avazal";
    default:
      return HARNESS_INFO[harness].name;
  }
};
