import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Logo } from "@avazal/ui/components/brand/logo";
import { cn } from "@avazal/ui/lib/utils";
import { AgentMark } from "@/components/agents/agent-mark";
import type { ShownAgent } from "@/triggers/shown-agent";

export function AgentIcon({
  harness,
  size,
}: {
  readonly harness: ShownAgent;
  readonly size: 12 | 16 | 20;
}) {
  switch (harness) {
    case null:
      return null;
    case "avazal":
      return size === 12 ? (
        <Logo aria-hidden className="size-3 text-ink" />
      ) : (
        <span
          className={cn(
            "flex shrink-0 items-center justify-center rounded-sm bg-ink",
            size === 16 ? "size-4" : "size-5"
          )}
        >
          <Logo
            aria-hidden
            className={cn("text-panel", size === 16 ? "size-3" : "size-3.5")}
          />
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
