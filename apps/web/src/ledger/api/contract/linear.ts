import { Schema } from "effect";

const LinearConnection = Schema.Struct({
  organizationId: Schema.String,
  name: Schema.String,
  urlKey: Schema.String,
  status: Schema.Literal("waiting", "live", "disconnected", "revoked"),
});

export type LinearConnection = typeof LinearConnection.Type;

export const isActiveLinear = ({ status }: LinearConnection) =>
  status === "live" || status === "waiting";

export const LinearStatus = Schema.Struct({
  configured: Schema.Boolean,
  connections: Schema.Array(LinearConnection),
});
