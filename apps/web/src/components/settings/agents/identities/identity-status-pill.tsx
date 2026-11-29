import type { AgentIdentity } from "@avazal/schema/agents/identity";
import type { BotStatus } from "@avazal/schema/agents/identity-posting";
import { Badge } from "@avazal/ui/components/badge/badge";
import { identityStatus } from "@/settings/agents/identity-view";

export function IdentityStatusPill({
  bot,
  identity,
  keys,
}: {
  readonly bot: BotStatus | undefined;
  readonly identity: AgentIdentity;
  readonly keys: number;
}) {
  const { label, tone } = identityStatus(identity, keys, bot);
  return (
    <Badge className="gap-1.5 border-0 bg-chip" variant="status">
      <Badge.Dot tone={tone} />
      {label}
    </Badge>
  );
}
