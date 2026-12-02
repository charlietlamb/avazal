import type { AgentApp } from "@avazal/schema/agents/agent-apps";
import { scopeSummary } from "@avazal/schema/agents/scope-levels";
import { PlugsConnectedIcon } from "@phosphor-icons/react";
import { RevocableRow } from "@/components/settings/api-keys/revocable-row";
import { SETTINGS_DATE } from "@/settings/api-keys/settings-date";

export function ConnectedAppRow({
  app,
  onDisconnect,
}: {
  readonly app: AgentApp;
  readonly onDisconnect: () => Promise<void>;
}) {
  return (
    <RevocableRow
      action="Disconnect"
      description={`${scopeSummary(app.scopes)} · Connected ${SETTINGS_DATE.format(app.connectedAt)}`}
      icon={PlugsConnectedIcon}
      name={app.name}
      onRevoke={onDisconnect}
      warning={`${app.name} loses access immediately. Connecting it again needs your approval.`}
    />
  );
}
