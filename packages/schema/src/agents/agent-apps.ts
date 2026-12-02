import { Schema } from "effect";
import { AgentScopes } from "./agent-scopes";

export const AgentAppId = Schema.NonEmptyTrimmedString.pipe(
  Schema.brand("AgentAppId")
);
export type AgentAppId = typeof AgentAppId.Type;

export const AgentApp = Schema.Struct({
  id: AgentAppId,
  name: Schema.String,
  uri: Schema.NullOr(Schema.String),
  scopes: AgentScopes,
  connectedAt: Schema.Date,
});
export type AgentApp = typeof AgentApp.Type;

export const AGENT_APPS_PATH = "/v1/agents/apps";
