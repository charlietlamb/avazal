import { Schema } from "effect";
import { DeviceCli } from "../connections/access";
import { RunEvent } from "../runs/events";
import { AgentRunId, DeviceCommandId } from "../runs/ids";

export const DeviceCommandPayload = Schema.Union(
  Schema.TaggedStruct("Start", {
    cli: DeviceCli,
    prompt: Schema.String,
    targetId: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("Send", {
    cli: DeviceCli,
    sessionId: Schema.String,
    text: Schema.String,
  })
);
export type DeviceCommandPayload = typeof DeviceCommandPayload.Type;

export const DEVICE_COMMAND_KINDS = [
  "Start",
  "Send",
] as const satisfies readonly DeviceCommandPayload["_tag"][];

export const DeviceCommand = Schema.Struct({
  id: DeviceCommandId,
  runId: Schema.NullOr(AgentRunId),
  payload: DeviceCommandPayload,
});
export type DeviceCommand = typeof DeviceCommand.Type;

export const DeviceCommandResult = Schema.Union(
  Schema.TaggedStruct("Started", {
    sessionId: Schema.String,
    url: Schema.NullOr(Schema.String),
  }),
  Schema.TaggedStruct("Sent", {}),
  Schema.TaggedStruct("Failed", { message: Schema.String })
);
export type DeviceCommandResult = typeof DeviceCommandResult.Type;

export const DeviceRunEvents = Schema.Struct({
  events: Schema.Array(RunEvent).pipe(Schema.minItems(1), Schema.maxItems(100)),
});
export type DeviceRunEvents = typeof DeviceRunEvents.Type;

export const DEVICE_COMMAND_EVENT = "command";

export const encodeDeviceCommand = (command: DeviceCommand) =>
  JSON.stringify(Schema.encodeSync(DeviceCommand)(command));

export const decodeDeviceCommand = Schema.decodeUnknownOption(
  Schema.parseJson(DeviceCommand)
);
