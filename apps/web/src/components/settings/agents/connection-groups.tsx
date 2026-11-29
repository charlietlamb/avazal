import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { Device } from "@avazal/schema/agents/devices/device";
import { ConnectionRow } from "@/components/settings/agents/connection-row";
import { DeviceRows } from "@/components/settings/agents/device-rows";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { useWorkspaces } from "@/components/shell/account/use-workspaces";

export function ConnectionGroups({
  devices,
  list,
  onReconnect,
  onRemove,
}: {
  readonly devices: readonly Device[];
  readonly list: readonly Connection[];
  readonly onReconnect: (connection: Connection) => void;
  readonly onRemove: (connection: Connection) => void;
}) {
  const team = useWorkspaces().active?.name ?? "the team";
  return (
    <>
      {list.length === 0 ? null : (
        <SettingsCard title="Connections">
          {list.map((connection) => (
            <ConnectionRow
              connection={connection}
              key={connection.id}
              onReconnect={() => onReconnect(connection)}
              onRemove={() => onRemove(connection)}
              team={team}
            />
          ))}
        </SettingsCard>
      )}
      {devices.length === 0 ? null : (
        <SettingsCard title="Computers">
          {devices.map((device) => (
            <DeviceRows device={device} key={device.id} />
          ))}
        </SettingsCard>
      )}
    </>
  );
}
