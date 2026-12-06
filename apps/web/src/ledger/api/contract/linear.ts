import { Schema } from "effect";

const LinearConnection = Schema.Struct({
  organizationId: Schema.String,
  name: Schema.String,
  urlKey: Schema.String,
  status: Schema.Literal("waiting", "live", "disconnected", "revoked"),
  lastEvent: Schema.optional(
    Schema.Struct({ at: Schema.String, title: Schema.String })
  ),
});

export type LinearConnection = typeof LinearConnection.Type;

export const isActiveLinear = ({ status }: LinearConnection) =>
  status === "live" || status === "waiting";

export const LinearStatus = Schema.Struct({
  configured: Schema.Boolean,
  connections: Schema.Array(LinearConnection),
});

const LinearTeam = Schema.Struct({
  id: Schema.String,
  key: Schema.String,
  name: Schema.String,
  issueCount: Schema.Int,
  selected: Schema.Boolean,
});

export type LinearTeam = typeof LinearTeam.Type;

export const LinearTeamPage = Schema.Struct({
  items: Schema.Array(LinearTeam),
});
