import { Schema } from "effect";
import { AgentDeviceId } from "../runs/ids";

export const Provider = Schema.Literal(
  "anthropic",
  "openai",
  "cursor",
  "devin",
  "capy",
  "hoplite",
  "fake"
);
export type Provider = typeof Provider.Type;

export const AccessKind = Schema.Literal(
  "key",
  "oauth",
  "routine",
  "device",
  "mirror"
);
export type AccessKind = typeof AccessKind.Type;

export const RunAccess = Schema.Literal("credits", ...AccessKind.literals);
export type RunAccess = typeof RunAccess.Type;

export const ConnectionAccessKind = Schema.Literal(
  "key",
  "oauth",
  "routine",
  "device"
);
export type ConnectionAccessKind = typeof ConnectionAccessKind.Type;

export const isConnectionAccess = Schema.is(ConnectionAccessKind);

export const PERSONAL_ONLY: ReadonlySet<AccessKind> = new Set([
  "routine",
  "device",
]);

export const DeviceCli = Schema.Literal("claude", "codex");
export type DeviceCli = typeof DeviceCli.Type;

export const isDeviceCli = Schema.is(DeviceCli);

export const Access = Schema.Union(
  Schema.TaggedStruct("Key", { hint: Schema.String }),
  Schema.TaggedStruct("OAuth", {
    scopes: Schema.Array(Schema.String),
    expiresAt: Schema.Date,
  }),
  Schema.TaggedStruct("Routine", { routineId: Schema.String }),
  Schema.TaggedStruct("Device", {
    deviceId: AgentDeviceId,
    deviceName: Schema.String,
    cli: DeviceCli,
    version: Schema.NullOr(Schema.String),
    plan: Schema.NullOr(Schema.String),
    online: Schema.Boolean,
    lastSeenAt: Schema.Date,
  })
);
export type Access = typeof Access.Type;

const KIND_OF_ACCESS = {
  Key: "key",
  OAuth: "oauth",
  Routine: "routine",
  Device: "device",
} as const satisfies Record<Access["_tag"], ConnectionAccessKind>;

export const accessKindOf = (access: Access) => KIND_OF_ACCESS[access._tag];
