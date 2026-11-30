import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  AGENT_KEYS_PATH,
  AgentKey,
  AgentKeyId,
  CreateAgentKey,
  CreatedAgentKey,
} from "../../agents/agent-keys";
import { Authentication } from "../authentication";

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
