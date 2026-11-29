import { accessKindOf } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { Button } from "@avazal/ui/components/buttons/button";
import { List } from "@avazal/ui/components/list/list";
import {
  accessDetail,
  credentialLabel,
  deviceOf,
  onlineTone,
} from "@/agents/agent-labels";
import { AgentMark } from "@/components/agents/agent-mark";
import { StatusLabel } from "@/components/agents/status-label";
import { SettingsLane } from "@/components/settings/layout/settings-lane";
import { SettingsRowMenu } from "@/components/settings/layout/settings-row-menu";

function ConnectionState({
  connection,
  onReconnect,
}: {
  readonly connection: Connection;
  readonly onReconnect: () => void;
}) {
  if (connection.status === "broken") {
    return (
      <>
        <span className="truncate text-destructive text-xs">
          {
            routeCopy(connection.harness, accessKindOf(connection.access))
              .broken
          }
        </span>
        <Button onClick={onReconnect} size="compact-sm" variant="hairline">
          Reconnect
        </Button>
      </>
    );
  }
  const device = deviceOf(connection.access);
  if (device === null) {
    return null;
  }
  return (
    <StatusLabel tone={onlineTone(device.online)}>
      {device.online ? "Online" : "Offline"}
    </StatusLabel>
  );
}

export function ConnectionRow({
  connection,
  onReconnect,
  onRemove,
}: {
  readonly connection: Connection;
  readonly onReconnect: () => void;
  readonly onRemove: () => void;
}) {
  return (
    <List.Row data-credential={connection.id} data-status={connection.status}>
      <AgentMark harness={connection.harness} />
      <List.Content className="flex-row items-center gap-3">
        <span className="w-24 shrink-0 truncate font-medium text-ink text-label">
          {HARNESS_INFO[connection.harness].name}
        </span>
        <span className="min-w-0 flex-1 truncate text-ink-muted text-label">
          {accessDetail(connection)}
        </span>
      </List.Content>
      <SettingsLane kind="connection">
        <ConnectionState connection={connection} onReconnect={onReconnect} />
      </SettingsLane>
      <SettingsRowMenu
        actions={
          connection.mine
            ? [{ label: "Remove", onSelect: onRemove, danger: true }]
            : []
        }
        label={credentialLabel(connection)}
      />
    </List.Row>
  );
}
