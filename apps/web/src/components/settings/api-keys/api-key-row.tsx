import type { AgentKey } from "@avazal/schema/agents/agent-keys";
import { scopeSummary } from "@avazal/schema/agents/scope-levels";
import { KeyIcon } from "@phosphor-icons/react";
import { RevocableRow } from "@/components/settings/api-keys/revocable-row";
import { SETTINGS_DATE } from "@/settings/api-keys/settings-date";

const usage = (key: AgentKey) =>
  [
    key.start === null ? null : `${key.start}…`,
    scopeSummary(key.scopes),
    key.lastUsedAt === null
      ? "Never used"
      : `Last used ${SETTINGS_DATE.format(key.lastUsedAt)}`,
    key.expiresAt === null
      ? "No expiry"
      : `Expires ${SETTINGS_DATE.format(key.expiresAt)}`,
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
  return (
    <RevocableRow
      action="Revoke"
      description={usage(agentKey)}
      icon={KeyIcon}
      name={agentKey.name}
      onRevoke={onRevoke}
      warning={`Agents using ${agentKey.name} lose access immediately. This can't be undone.`}
    />
  );
}
