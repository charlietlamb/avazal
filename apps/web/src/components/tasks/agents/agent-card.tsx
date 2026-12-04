import { type AgentClaim, agentKey } from "@avazal/schema/tasks/agent-claim";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { AgentStateMark } from "@/components/tasks/agents/agent-state-mark";
import { harnessName, roleOf } from "@/tasks/agents/agent-text";

const RUN_LINK = `inline-flex h-6 shrink-0 items-center gap-1.5 rounded-sm px-2 font-medium text-ink-body text-xs outline-none hover:bg-alpha-4 hover:text-ink ${FOCUS_RING_INSET}`;

export function AgentCard({ claim }: { readonly claim: AgentClaim }) {
  const harness = harnessName(claim.profile.harness);
  const name =
    claim.profile.name.trim() ||
    claim.profile.captain?.name.trim() ||
    harness ||
    "Agent";
  const detail = [roleOf(claim), harness, claim.target?.label.trim()]
    .filter((part) => part && part !== name)
    .join(" · ");

  return (
    <div
      className="min-w-0 rounded-control bg-fill-card shadow-frame"
      data-design="agent-card"
    >
      <div className="px-3 py-1">
        <Link
          aria-description={detail || undefined}
          aria-label={`Open ${name}`}
          className={`flex min-h-8 items-center gap-2 rounded-sm outline-none hover:bg-alpha-4 ${FOCUS_RING_INSET}`}
          search={{ agent: agentKey(claim.agent) }}
          title={detail ? `${name} · ${detail}` : name}
          to="/w/agents"
        >
          <span aria-hidden className="flex shrink-0">
            <AgentAvatar profile={{ ...claim.profile, name }} size={24} />
          </span>
          <span className="truncate font-semibold text-ink text-label">
            {name}
          </span>
        </Link>
      </div>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-2 gap-y-1 border-subtle border-t px-3 py-0.5">
        <AgentStateMark claim={claim} />
        {claim.runId === null ? null : (
          <Link
            className={RUN_LINK}
            search={{ run: claim.runId }}
            to="/w/agents"
          >
            Open run
            <ArrowRightIcon aria-hidden className="size-3 shrink-0" />
          </Link>
        )}
      </div>
    </div>
  );
}
