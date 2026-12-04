import { Target } from "@avazal/harnesses/schema/harness";
import { Schema } from "effect";
import { DeviceCli } from "../connections/access";
import { AgentDeviceId } from "../runs/ids";

export const CliStatus = Schema.Struct({
  cli: DeviceCli,
  version: Schema.NullOr(Schema.String),
  signedIn: Schema.Boolean,
  account: Schema.NullOr(Schema.String),
  plan: Schema.NullOr(Schema.String),
  targets: Schema.Array(Target).pipe(Schema.maxItems(200)),
});
export type CliStatus = typeof CliStatus.Type;

export const DeviceRegistration = Schema.Struct({
  name: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(120)),
  clis: Schema.Array(CliStatus).pipe(
    Schema.maxItems(DeviceCli.literals.length)
  ),
});
export type DeviceRegistration = typeof DeviceRegistration.Type;

export const Device = Schema.Struct({
  id: AgentDeviceId,
  ...DeviceRegistration.fields,
  online: Schema.Boolean,
  lastSeenAt: Schema.Date,
});
export type Device = typeof Device.Type;
