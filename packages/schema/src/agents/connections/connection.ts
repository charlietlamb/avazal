import { HarnessId, Target } from "@avazal/harnesses/schema/harness";
import { Schema } from "effect";
import { AgentConnectionId, AgentDeviceId } from "../runs/ids";
import { Access, DeviceCli, Provider } from "./access";

export const ConnectionStatus = Schema.Literal("ok", "broken");
export type ConnectionStatus = typeof ConnectionStatus.Type;

export const Connection = Schema.Struct({
  id: AgentConnectionId,
  provider: Provider,
  harness: HarnessId,
  access: Access,
  label: Schema.String,
  principal: Schema.String,
  shared: Schema.Boolean,
  mine: Schema.Boolean,
  status: ConnectionStatus,
  targets: Schema.Array(Target),
  createdAt: Schema.Date,
});
export type Connection = typeof Connection.Type;

export const KEY_MIN_LENGTH = 8;

export const ConnectInput = Schema.Union(
  Schema.TaggedStruct("PasteKey", {
    key: Schema.Trim.pipe(
      Schema.minLength(KEY_MIN_LENGTH),
      Schema.maxLength(512)
    ),
    shared: Schema.Boolean,
  }),
  Schema.TaggedStruct("PasteRoutine", {
    fireUrl: Schema.Trim.pipe(Schema.maxLength(512)),
    token: Schema.Redacted(
      Schema.Trim.pipe(Schema.minLength(KEY_MIN_LENGTH), Schema.maxLength(512))
    ),
  }),
  Schema.TaggedStruct("OAuthCallback", {
    state: Schema.String,
    code: Schema.Redacted(Schema.String),
  }),
  Schema.TaggedStruct("LinkDevice", { deviceId: AgentDeviceId, cli: DeviceCli })
);
export type ConnectInput = typeof ConnectInput.Type;

export const AuthorizeInput = Schema.Struct({
  provider: Provider,
  shared: Schema.Boolean,
});
export type AuthorizeInput = typeof AuthorizeInput.Type;

export const OAuthCallbackParams = Schema.Struct({
  state: Schema.String,
  code: Schema.optional(Schema.String),
  error: Schema.optional(Schema.String),
});
