import { Schema } from "effect";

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

const DeviceCli = Schema.Literal("claude", "codex");

export const Access = Schema.Union(
  Schema.TaggedStruct("Key", { hint: Schema.String }),
  Schema.TaggedStruct("OAuth", {
    scopes: Schema.Array(Schema.String),
    expiresAt: Schema.Date,
  }),
  Schema.TaggedStruct("Routine", { routineId: Schema.String }),
  Schema.TaggedStruct("Device", {
    deviceId: Schema.String,
    deviceName: Schema.String,
    cli: DeviceCli,
    online: Schema.Boolean,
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
