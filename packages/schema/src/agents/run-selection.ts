import { Schema } from "effect";
import { AgentDeviceId } from "./device-id";
import { DeviceHarness, DeviceRunDraft } from "./devices";
import { AgentPick, RunDraft } from "./runs/run";

export const DevicePick = Schema.Struct({
  deviceId: AgentDeviceId,
  harness: DeviceHarness,
  folderId: DeviceRunDraft.fields.folderId,
});
export const RunSelection = Schema.Union(AgentPick, DevicePick);
export type RunSelection = typeof RunSelection.Type;
export const StartRunDraft = Schema.Union(
  RunDraft,
  Schema.Struct({ ...DeviceRunDraft.fields, deviceId: AgentDeviceId })
);
export type StartRunDraft = typeof StartRunDraft.Type;
