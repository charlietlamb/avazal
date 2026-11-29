import type { AgentDeviceId } from "../runs/ids";

export const DEVICES_PATH = "/v1/agents/devices";

export const devicePath = (deviceId: AgentDeviceId) =>
  `${DEVICES_PATH}/${encodeURIComponent(deviceId)}`;
