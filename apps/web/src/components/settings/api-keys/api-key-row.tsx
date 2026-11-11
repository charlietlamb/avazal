import type { AgentKey } from "@avazal/schema/agents/agent-keys";
import { Button } from "@avazal/ui/components/buttons/button";
import { ConfirmDialog } from "@avazal/ui/components/dialog/confirm-dialog";
import { useState } from "react";
import { ApiKeyLine } from "@/components/settings/api-keys/api-key-line";
import { scopeSummary } from "@/settings/api-keys/agent-scope-options";

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

const usage = (key: AgentKey) =>
  [
    key.start === null ? null : `${key.start}…`,
    scopeSummary(key.scopes),
    key.lastUsedAt === null
      ? "Never used"
      : `Last used ${DATE.format(key.lastUsedAt)}`,
    key.expiresAt === null
      ? "No expiry"
      : `Expires ${DATE.format(key.expiresAt)}`,
  ]
    .filter(Boolean)
    .join(" · ");

export function ApiKeyRow({
  agentKey,
  onRevoke,
}: {
  readonly agentKey: AgentKey;
  readonly onRevoke: () => Promise<void>;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <ApiKeyLine
        action={
          <Button
            onClick={() => setConfirming(true)}
            size="mail"
            variant="line"
          >
            Revoke
          </Button>
        }
        description={usage(agentKey)}
        name={agentKey.name}
      />
      <ConfirmDialog
        confirmLabel="Revoke"
        description={`Agents using ${agentKey.name} lose access immediately. This can't be undone.`}
        onClose={() => setConfirming(false)}
        onConfirm={onRevoke}
        open={confirming}
        title={`Revoke ${agentKey.name}?`}
        tone="destructive"
      />
    </>
  );
}
