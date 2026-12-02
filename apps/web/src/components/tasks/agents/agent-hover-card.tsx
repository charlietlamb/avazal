import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { HoverPreview } from "@avazal/ui/components/overlays/preview-card";
import type { ReactNode } from "react";
import { AgentSummary } from "@/components/tasks/agents/agent-summary";

export function AgentHoverCard({
  children,
  claim,
}: {
  readonly children: ReactNode;
  readonly claim: AgentClaim;
}) {
  return (
    <HoverPreview
      card={<AgentSummary claim={claim} />}
      className="w-72 p-3"
      trigger={
        <span
          className="flex min-w-0 flex-1 items-center gap-1.5"
          data-design="agent-cell"
        />
      }
    >
      {children}
    </HoverPreview>
  );
}
