import { type AgentClaim, agentKey } from "@avazal/schema/tasks/agent-claim";
import { Link } from "@tanstack/react-router";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { AgentBreadcrumb } from "@/components/tasks/agents/agent-breadcrumb";
import { AgentStateMark } from "@/components/tasks/agents/agent-state-mark";
import { claimLine, roleOf } from "@/tasks/agents/agent-text";

export function AgentSummary({ claim }: { readonly claim: AgentClaim }) {
  const role = roleOf(claim);
  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-design="agent-summary">
      <div className="flex min-w-0 items-center gap-2">
        <Link
          aria-label={`Open ${claim.profile.name}`}
          className="flex shrink-0 rounded-sm outline-none focus-visible:inset-ring focus-visible:inset-ring-tab-edge"
          search={{ agent: agentKey(claim.agent) }}
          to="/w/agents"
        >
          <AgentAvatar profile={claim.profile} size={24} />
        </Link>
        <span className="min-w-0 flex-1 truncate text-label leading-4.5">
          <span className="font-medium text-ink">{claim.profile.name}</span>
          {role === null ? null : (
            <span className="text-ink-muted"> · {role}</span>
          )}
        </span>
        <AgentStateMark claim={claim} />
      </div>
      <span className="truncate text-ink-muted text-xs leading-4">
        {claimLine(claim)}
      </span>
      <AgentBreadcrumb claim={claim} />
    </div>
  );
}
