import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { cn } from "@avazal/ui/lib/utils";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";

export function AgentView({
  claim,
  done,
}: {
  readonly claim: AgentClaim;
  readonly done: boolean;
}) {
  return (
    <span
      className="flex min-w-0 items-center gap-1.5"
      data-design="agent-cell"
    >
      <span className={cn("flex shrink-0", done && "opacity-55")}>
        <AgentAvatar profile={claim.profile} />
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-label leading-4.5",
          done ? "text-ink-faint" : "text-ink-body"
        )}
      >
        {claim.profile.name}
      </span>
    </span>
  );
}
