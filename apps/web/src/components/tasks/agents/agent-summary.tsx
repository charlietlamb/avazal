import { type AgentClaim, agentKey } from "@avazal/schema/tasks/agent-claim";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { Link } from "@tanstack/react-router";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { AgentBreadcrumb } from "@/components/tasks/agents/agent-breadcrumb";
import { AgentStateMark } from "@/components/tasks/agents/agent-state-mark";
import { claimLine, harnessName, roleOf } from "@/tasks/agents/agent-text";

export function AgentSummary({ claim }: { readonly claim: AgentClaim }) {
  const role = roleOf(claim);
  const name =
    claim.profile.name.trim() ||
    claim.profile.captain?.name.trim() ||
    harnessName(claim.profile.harness) ||
    "Agent";
  const provenance = claimLine(claim);
  return (
    <div
      className="flex min-w-0 flex-col gap-2 p-3"
      data-design="agent-summary"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <Link
          aria-label={`Open ${name}`}
          className={`flex min-w-0 grow basis-36 items-center gap-2 rounded-sm outline-none hover:bg-alpha-4 ${FOCUS_RING_INSET}`}
          search={{ agent: agentKey(claim.agent) }}
          to="/agents"
        >
          <span className="flex shrink-0">
            <AgentAvatar profile={{ ...claim.profile, name }} size={24} />
          </span>
          <span className="flex min-w-0 items-baseline whitespace-nowrap">
            <span
              className="truncate font-semibold text-ink text-label"
              title={name}
            >
              {name}
            </span>
            {role === null ? null : (
              <span className="shrink-0 whitespace-pre text-ink-muted text-xs">
                {" "}
                · {role}
              </span>
            )}
          </span>
        </Link>
        <AgentStateMark claim={claim} />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <AgentBreadcrumb claim={claim} name={name} />
        <span className="truncate text-ink-muted text-xs" title={provenance}>
          {provenance}
        </span>
      </div>
    </div>
  );
}
