import { isDeviceCli } from "@avazal/schema/agents/connections/access";
import type { Connection } from "@avazal/schema/agents/connections/connection";
import { routeCopy } from "@avazal/schema/agents/connections/route-copy";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { Button } from "@avazal/ui/components/buttons/button";
import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import { LaptopIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { cliLine } from "@/agents/agent-labels";
import { devicesQuery } from "@/agents/agents-queries";
import { useConnect } from "@/agents/use-credential-actions";
import { PendingNote } from "@/components/settings/agents/connect/pending-note";
import { POLL } from "@/data/policy";

export function DevicePanel({
  harness,
  onCancel,
  onConnected,
}: {
  readonly harness: HarnessId;
  readonly onCancel: () => void;
  readonly onConnected: (connection: Connection) => unknown;
}) {
  const devices =
    useQuery({ ...devicesQuery(), refetchInterval: POLL.preparing }).data ?? [];
  const { failure, pending, submit } = useConnect(onConnected);
  const { name } = HARNESS_INFO[harness];
  const found = devices.flatMap((device) => {
    const status = device.clis.find(({ cli }) => cli === harness);
    return status === undefined ? [] : [{ device, status }];
  });
  if (!(isDeviceCli(harness) && found.some(({ device }) => device.online))) {
    const offline = found[0]?.device.name;
    return (
      <>
        <PendingNote title="Waiting for your Mac">
          {offline === undefined
            ? `Open Avazal on a Mac with ${name} installed and signed in.`
            : `${offline} is offline. Open Avazal on it to connect.`}
        </PendingNote>
        <footer className="flex justify-end">
          <Button onClick={onCancel} size="mail" variant="line">
            Cancel
          </Button>
        </footer>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col divide-y divide-border-subtle rounded-control ring-1 ring-border ring-inset">
        {found.map(({ device, status }) => (
          <div
            className="flex min-h-11 items-center gap-2.5 px-3 py-2"
            data-device={device.id}
            key={device.id}
          >
            <LaptopIcon
              aria-hidden="true"
              className="size-4.5 shrink-0 text-icon"
            />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium text-ink text-label leading-5">
                {device.name}
              </span>
              <span className="text-ink-faint text-xs leading-4">
                {device.online ? "Online" : "Offline"} · {cliLine(status)}
              </span>
            </div>
            <Button
              disabled={pending || !status.signedIn || !device.online}
              onClick={() =>
                submit({
                  _tag: "LinkDevice",
                  deviceId: device.id,
                  cli: harness,
                })
              }
              size="mail"
              variant="default"
            >
              {routeCopy(harness, "device").action}
            </Button>
          </div>
        ))}
      </div>
      {failure === null ? null : (
        <DialogFrame.Failure reason={failure} title="Couldn't link your Mac" />
      )}
      <p className="text-ink-faint text-xs leading-4">
        Runs start from {name} on your Mac and use your plan.
      </p>
    </>
  );
}
