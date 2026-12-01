import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { cn } from "@avazal/ui/lib/utils";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { AgentHoverCard } from "@/components/tasks/agents/agent-hover-card";
import { AgentStateMark } from "@/components/tasks/agents/agent-state-mark";
import type { CellPlace } from "@/components/tasks/cells/cell-look";

export function AgentView({
  claim,
  done,
  place,
}: {
  readonly claim: AgentClaim;
  readonly done: boolean;
  readonly place: CellPlace;
}) {
  const compact = place === "list";
  return (
    <AgentHoverCard claim={claim}>
      <span className={cn("flex shrink-0", done && "opacity-55")}>
        <AgentAvatar profile={claim.profile} />
      </span>
      {compact ? null : (
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-label leading-4.5",
            done ? "text-ink-faint" : "text-ink-body"
          )}
        >
          {claim.profile.name}
        </span>
      )}
      <AgentStateMark claim={claim} compact={compact} />
    </AgentHoverCard>
  );
}
