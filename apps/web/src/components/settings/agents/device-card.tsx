import type { Device } from "@avazal/schema/agents/devices/device";
import { List } from "@avazal/ui/components/list/list";
import { plural } from "@avazal/ui/lib/text/plural";
import { ago } from "@avazal/ui/lib/time/time-label";
import { cliLine, onlineTone } from "@/agents/agent-labels";
import { useNow } from "@/agents/use-now";
import { StatusLabel } from "@/components/agents/status-label";
import { SettingsCard } from "@/components/settings/layout/settings-card";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

export function DeviceCard({ device }: { readonly device: Device }) {
  const now = useNow();
  return (
    <SettingsCard
      title={device.name}
      trailing={
        <StatusLabel tone={onlineTone(device.online)}>
          Seen {ago(device.lastSeenAt, now)}
        </StatusLabel>
      }
    >
      {device.clis.map((status) => (
        <List.Row data-device-cli={status.cli} key={status.cli}>
          <span aria-hidden="true" className="size-4 shrink-0" />
          <List.Content className="flex-row items-center gap-3">
            <span className="w-24 shrink-0 font-medium text-ink text-label">
              {status.cli}
            </span>
            <span className="min-w-0 flex-1 truncate font-mono text-ink-muted text-xs">
              {cliLine(status)}
            </span>
          </List.Content>
          <SettingsLane kind="connection">
            <span className="text-ink-faint text-xs">
              {plural(status.targets.length, "repo")}
            </span>
          </SettingsLane>
          <span aria-hidden="true" className="size-7 shrink-0" />
        </List.Row>
      ))}
    </SettingsCard>
  );
}
