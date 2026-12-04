import type { Connection } from "@avazal/schema/agents/connections/connection";
import type { Device } from "@avazal/schema/agents/devices/device";
import { SettingsFrame } from "@avazal/ui/components/settings-frame/settings-frame";
import { ConnectionRow } from "@/components/settings/agents/connection-row";
import { DeviceRows } from "@/components/settings/agents/device-rows";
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
        <SettingsFrame.Card title="Connections">
          {list.map((connection) => (
            <ConnectionRow
              connection={connection}
              key={connection.id}
              onReconnect={() => onReconnect(connection)}
              onRemove={() => onRemove(connection)}
              team={team}
            />
          ))}
        </SettingsFrame.Card>
      )}
      {devices.length === 0 ? null : (
        <SettingsFrame.Card title="Computers">
          {devices.map((device) => (
            <DeviceRows device={device} key={device.id} />
          ))}
        </SettingsFrame.Card>
      )}
    </>
  );
}
