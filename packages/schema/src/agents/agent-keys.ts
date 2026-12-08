import { Schema } from "effect";
import { AgentScopes } from "./agent-scopes";
import { AgentIdentityWireId } from "./identity";

export const AgentKeyId = Schema.NonEmptyTrimmedString.pipe(
  Schema.brand("AgentKeyId")
);
export type AgentKeyId = typeof AgentKeyId.Type;

export const AgentKey = Schema.Struct({
  id: AgentKeyId,
  name: Schema.String,
  start: Schema.NullOr(Schema.String),
  scopes: AgentScopes,
  identityId: Schema.NullOr(AgentIdentityWireId),
  createdAt: Schema.Date,
  expiresAt: Schema.NullOr(Schema.Date),
  lastUsedAt: Schema.NullOr(Schema.Date),
});
export type AgentKey = typeof AgentKey.Type;

export const MAX_KEY_DAYS = 365;

export const DEFAULT_KEY_DAYS = 90;

export const KEY_EXPIRY_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: String(MAX_KEY_DAYS), label: "1 year" },
];

export const AGENT_KEYS_PATH = "/v1/agents/keys";

export const CreateAgentKey = Schema.Struct({
  name: Schema.Trim.pipe(Schema.minLength(1), Schema.maxLength(64)),
  scopes: AgentScopes,
  expiresInDays: Schema.optional(
    Schema.Int.pipe(Schema.between(1, MAX_KEY_DAYS))
  ),
  endsWithSession: Schema.optional(Schema.Boolean),
});
export type CreateAgentKey = typeof CreateAgentKey.Type;

export const CreatedAgentKey = Schema.Struct({
  key: AgentKey,
  secret: Schema.String,
});
export type CreatedAgentKey = typeof CreatedAgentKey.Type;
