import { List } from "@avazal/ui/components/list/list";
import { plural } from "@avazal/ui/lib/text/plural";
import type { DeviceGroup } from "@/agents/device-groups";
import { StatusLabel } from "@/components/agents/status-label";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function DeviceCard({ group }: { readonly group: DeviceGroup }) {
  const { device } = group;
  return (
    <SettingsCard
      title={device.deviceName}
      trailing={
        <StatusLabel tone={device.online ? "ok" : "neutral"}>
          {device.online ? "Online" : "Offline"}
        </StatusLabel>
      }
    >
      {group.rows.map(({ connection, device: { cli } }) => (
        <List.Row data-device-cli={cli} key={connection.id}>
          <span aria-hidden="true" className="size-4 shrink-0" />
          <List.Content className="flex-row items-center gap-3">
            <span className="w-24 shrink-0 font-medium text-ink text-label">
              {cli}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-ink-muted text-xs">
              {connection.status === "ok" ? "signed in" : "signed out"}
            </span>
          </List.Content>
          <SettingsLane kind="connection">
            <span className="text-ink-faint text-xs">
              {plural(connection.targets.length, "repo")}
            </span>
          </SettingsLane>
          <span aria-hidden="true" className="size-7 shrink-0" />
        </List.Row>
      ))}
    </SettingsCard>
  );
}
