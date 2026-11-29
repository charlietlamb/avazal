import type { CliStatus, Device } from "@avazal/schema/agents/devices/device";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import { List } from "@avazal/ui/components/list/list";
import { plural } from "@avazal/ui/lib/text/plural";
import { ago } from "@avazal/ui/lib/time/time-label";
import { LaptopIcon } from "@phosphor-icons/react";
import { onlineTone } from "@/agents/agent-labels";
import { useNow } from "@/agents/use-now";
import { AgentMark } from "@/components/agents/agent-mark";
import { StatusLabel } from "@/components/agents/status-label";
import { SettingsLane } from "@/components/settings/layout/settings-lane";

const toolDetail = ({ plan, targets, version }: CliStatus) =>
  [
    ...(plan === null ? [] : [plan]),
    ...(version === null ? [] : [`Version ${version}`]),
    plural(targets.length, "repo"),
  ].join(" · ");

export function DeviceRows({ device }: { readonly device: Device }) {
  const now = useNow();
  return (
    <>
      <List.Row data-device={device.id}>
        <LaptopIcon
          aria-hidden="true"
          className={
            device.online
              ? "size-5 shrink-0 text-icon"
              : "size-5 shrink-0 text-ink-faint"
          }
        />
        <List.Content>
          <span className="font-medium text-ink text-label leading-5">
            {device.name}
          </span>
        </List.Content>
        <SettingsLane kind="connection">
          <StatusLabel tone={onlineTone(device.online)}>
            {device.online
              ? "Online"
              : `Offline · seen ${ago(device.lastSeenAt, now)}`}
          </StatusLabel>
        </SettingsLane>
        <span aria-hidden="true" className="size-7 shrink-0" />
      </List.Row>
      {device.clis.map((status) => (
        <List.Row
          className="bg-alpha-4 pl-12"
          data-device-cli={status.cli}
          key={status.cli}
        >
          <AgentMark harness={status.cli} />
          <List.Content className="flex-row flex-wrap items-baseline gap-x-3">
            <span className="w-24 shrink-0 text-ink-body text-label leading-5">
              {HARNESS_INFO[status.cli].name}
            </span>
            <span className="min-w-0 flex-1 text-ink-faint text-label leading-5">
              {toolDetail(status)}
            </span>
          </List.Content>
          <SettingsLane kind="status">
            <StatusLabel tone={status.signedIn ? "ok" : "neutral"}>
              {status.signedIn ? "Signed in" : "Signed out"}
            </StatusLabel>
          </SettingsLane>
          <span aria-hidden="true" className="size-7 shrink-0" />
        </List.Row>
      ))}
    </>
  );
}
