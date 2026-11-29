import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import { AgentScopes } from "./agent-scopes";

export const AgentKeyId = Schema.NonEmptyTrimmedString.pipe(
  Schema.brand("AgentKeyId")
);
export type AgentKeyId = typeof AgentKeyId.Type;

export const AgentKey = Schema.Struct({
  id: AgentKeyId,
  name: Schema.String,
  start: Schema.NullOr(Schema.String),
  scopes: AgentScopes,
  identityId: Schema.NullOr(Schema.String),
  createdAt: Schema.Date,
  expiresAt: Schema.NullOr(Schema.Date),
  lastUsedAt: Schema.NullOr(Schema.Date),
});
export type AgentKey = typeof AgentKey.Type;

export const MAX_KEY_DAYS = 365;

export const DEFAULT_KEY_DAYS = 90;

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

export class AgentKeysApi extends HttpApiGroup.make("agentKeys")
  .add(
    HttpApiEndpoint.get("list", AGENT_KEYS_PATH).addSuccess(
      Schema.Array(AgentKey)
    )
  )
  .add(
    HttpApiEndpoint.post("create", AGENT_KEYS_PATH)
      .setPayload(CreateAgentKey)
      .addSuccess(CreatedAgentKey, { status: 201 })
  )
  .add(
    HttpApiEndpoint.del("revoke", `${AGENT_KEYS_PATH}/:keyId`)
      .setPath(Schema.Struct({ keyId: AgentKeyId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
