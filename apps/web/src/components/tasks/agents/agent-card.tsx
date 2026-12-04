import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { Link } from "@tanstack/react-router";
import { AgentHistory } from "@/components/tasks/agents/agent-history";
import { AgentSummary } from "@/components/tasks/agents/agent-summary";

const FOOTER_LINK =
  "rounded-sm text-ink-muted text-xs leading-4 outline-none hover:text-ink focus-visible:text-ink";

export function AgentCard({ claim }: { readonly claim: AgentClaim }) {
  return (
    <div
      className="flex flex-col gap-2.5 rounded-lg p-3 shadow-line"
      data-design="agent-card"
    >
      <AgentSummary claim={claim} />
      {claim.runId === null && claim.history.length === 0 ? null : (
        <div className="flex items-center justify-between border-subtle border-t pt-2.5">
          {claim.runId === null ? (
            <span />
          ) : (
            <Link
              className={FOOTER_LINK}
              search={{ run: claim.runId }}
              to="/w/agents"
            >
              Open run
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
