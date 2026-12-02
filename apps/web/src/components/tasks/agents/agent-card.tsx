import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { FOCUS_RING_INSET } from "@avazal/ui/lib/keyboard/focus";
import { ArrowRightIcon } from "@phosphor-icons/react";
import { Link } from "@tanstack/react-router";
import { AgentHistory } from "@/components/tasks/agents/agent-history";
import { AgentSummary } from "@/components/tasks/agents/agent-summary";

const FOOTER_LINK = `inline-flex h-6 items-center gap-1.5 rounded-sm px-2 font-medium text-ink-body text-xs outline-none hover:bg-alpha-4 hover:text-ink ${FOCUS_RING_INSET}`;

export function AgentCard({ claim }: { readonly claim: AgentClaim }) {
  return (
    <div
      className="min-w-0 rounded-control bg-fill-card shadow-frame"
      data-design="agent-card"
    >
      <AgentSummary claim={claim} />
      {claim.runId === null && claim.history.length === 0 ? null : (
        <div className="flex flex-wrap items-center justify-between gap-x-2 border-subtle border-t px-1 py-1">
          {claim.runId === null ? null : (
            <Link
              className={FOOTER_LINK}
              search={{ run: claim.runId }}
              to="/agents"
            >
              Open run
              <ArrowRightIcon aria-hidden className="size-3 shrink-0" />
            </Link>
          )}
          {claim.history.length === 0 ? null : (
            <AgentHistory history={claim.history} />
          )}
        </div>
      )}
    </div>
  );
}
