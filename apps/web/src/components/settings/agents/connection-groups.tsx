import type { Connection } from "@avazal/schema/agents/connections/connection";
import { EmptyState } from "@avazal/ui/components/feedback/empty-state";
import { List } from "@avazal/ui/components/list/list";
import { useQuery } from "@tanstack/react-query";
import { devicesQuery } from "@/agents/agents-queries";
import { ConnectionRow } from "@/components/settings/agents/connection-row";
import { DeviceCard } from "@/components/settings/agents/device-card";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";

export function ConnectionGroups({
  list,
  onReconnect,
  onRemove,
}: {
  readonly list: readonly Connection[];
  readonly onReconnect: (connection: Connection) => void;
  readonly onRemove: (connection: Connection) => void;
}) {
  const workspace = useWorkspaces().active?.name ?? "the team";
  const devices = useQuery(devicesQuery()).data ?? [];
  const yours = list.filter(({ mine, shared }) => mine && !shared);
  const shared = list.filter((connection) => connection.shared);
  const rows = (connections: readonly Connection[]) =>
    connections.map((connection) => (
      <ConnectionRow
        connection={connection}
        key={connection.id}
        onReconnect={() => onReconnect(connection)}
        onRemove={() => onRemove(connection)}
      />
    ));
  return (
    <>
      <SettingsCard title="Yours">
        {yours.length === 0 ? (
          <List.Empty variant="inline">
            <EmptyState.Title>No coding agents yet</EmptyState.Title>
            <EmptyState.Description>
              Connect one to start your first run.
            </EmptyState.Description>
          </List.Empty>
        ) : (
          rows(yours)
        )}
      </SettingsCard>
      {shared.length === 0 ? null : (
        <SettingsCard title={`Shared with ${workspace}`}>
          {rows(shared)}
        </SettingsCard>
      )}
      {devices.map((device) => (
        <DeviceCard device={device} key={device.id} />
      ))}
    </>
  );
}
