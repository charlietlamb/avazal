import { isDeviceCli } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { useQuery } from "@tanstack/react-query";
import { cliLine, onlineTone } from "@/agents/agent-labels";
import { devicesQuery } from "@/agents/agents-queries";
import { useConnect } from "@/agents/use-credential-actions";
import { StatusLabel } from "@/components/agents/status-label";
import { ConnectHeader } from "@/components/settings/agents/connect/connect-header";
import { ConnectStatus } from "@/components/settings/agents/connect/connect-status";

const POLL_MS = 3000;

export function ConnectDeviceStep({
  harness,
  onBack,
  onConnected,
}: {
  readonly harness: HarnessId;
  readonly onBack: () => void;
  readonly onConnected: (connection: Connection) => unknown;
}) {
  const devices =
    useQuery({ ...devicesQuery(), refetchInterval: POLL_MS }).data ?? [];
  const { failure, pending, submit } = useConnect(onConnected);
  const { name } = HARNESS_INFO[harness];
  const copy = routeCopy(harness, "device");
  const back = (
    <Button onClick={onBack} size="mail" variant="line">
      Back
    </Button>
  );
  const found = devices.flatMap((device) => {
    const status = device.clis.find(({ cli }) => cli === harness);
    return status === undefined ? [] : [{ device, status }];
  });
  if (!isDeviceCli(harness) || found.length === 0) {
    return (
      <ConnectStatus
        actions={back}
        harness={harness}
        headline="Waiting for your Mac"
        title={copy.heading}
        tone="pending"
      >
        Open the Avazal app on your Mac with {name} installed and signed in.
      </ConnectStatus>
    );
  }
  return (
    <>
      <ConnectHeader harness={harness} title={copy.heading}>
        Runs start from {name} on your Mac and use your plan.
      </ConnectHeader>
      <div className="-mx-2 flex flex-col">
        {found.map(({ device, status }) => (
          <div
            className="flex h-10 items-center gap-3 rounded-md px-2 hover:bg-menu-selected"
            data-device={device.id}
            key={device.id}
          >
            <StatusLabel
              className="flex-1 text-ink text-label"
              tone={onlineTone(device.online)}
            >
              {device.name}
            </StatusLabel>
            <span className="shrink-0 font-mono text-ink-muted text-xs">
              {cliLine(status)}
            </span>
            <Button
              disabled={pending || !status.signedIn}
              onClick={() =>
                submit({
                  _tag: "LinkDevice",
                  deviceId: device.id,
                  cli: harness,
                })
              }
              size="compact-sm"
              variant="hairline"
            >
              {copy.action}
            </Button>
          </div>
        ))}
      </div>
      {failure === null ? null : (
        <DialogFrame.Failure reason={failure} title="Couldn't link your Mac" />
      )}
      <footer className="flex justify-end">{back}</footer>
    </>
  );
}
