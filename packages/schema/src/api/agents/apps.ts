import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { AGENT_APPS_PATH, AgentApp, AgentAppId } from "../../agents/agent-apps";
import { Authentication } from "../authentication";

export class AgentAppsApi extends HttpApiGroup.make("agentApps")
  .add(
    HttpApiEndpoint.get("list", AGENT_APPS_PATH).addSuccess(
      Schema.Array(AgentApp)
    )
  )
  .add(
    HttpApiEndpoint.del("revoke", `${AGENT_APPS_PATH}/:appId`)
      .setPath(Schema.Struct({ appId: AgentAppId }))
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
