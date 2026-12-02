import type { AgentClaim } from "@avazal/schema/tasks/agent-claim";
import { CircleDashedIcon, FolderIcon } from "@phosphor-icons/react";
import { AgentMark } from "@/components/agents/agent-mark";
import { AgentAvatar } from "@/components/tasks/agents/agent-avatar";
import { AgentStateMark } from "@/components/tasks/agents/agent-state-mark";
import type { GroupLevel } from "@/tasks/agents/agent-group";

const GLYPH = "size-4 shrink-0 text-ink-muted";

export function AgentGroupLead({
  claim,
  level,
}: {
  readonly claim: AgentClaim | null;
  readonly level: GroupLevel | null;
}) {
  if (claim === null) {
    return <CircleDashedIcon aria-hidden className={GLYPH} />;
  }
  switch (level) {
    case "harness":
      return claim.profile.harness === null ? (
        <AgentAvatar profile={claim.profile} />
      ) : (
        <AgentMark harness={claim.profile.harness} size={16} />
      );
    case "project":
      return <FolderIcon aria-hidden className={GLYPH} />;
    case "state":
      return <AgentStateMark claim={claim} compact />;
    case "captain":
    case null:
      return <AgentAvatar profile={claim.profile} />;
    default:
      return level satisfies never;
  }
}
