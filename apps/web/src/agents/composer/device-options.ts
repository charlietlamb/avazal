import type { DeviceView } from "@avazal/schema/agents/devices";
import type { AgentOption } from "./agent-choices";

export const deviceOptions = (
  devices: readonly DeviceView[],
  userId: string | undefined
): readonly AgentOption[] =>
  devices
    .filter((device) => device.canStart && device.folders.length > 0)
    .flatMap((device) =>
      device.agents.map(({ harness, label }) => ({
        kind: "device" as const,
        id: `${device.id}:${harness}`,
        deviceId: device.id,
        harness,
        name: `${device.owner.userId === userId ? "This computer" : `${device.owner.name.split(" ")[0]}'s computer`} · ${label}`,
        targets: device.folders,
        online: device.online,
      }))
    );
