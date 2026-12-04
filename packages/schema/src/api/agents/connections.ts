import { AgentRejected } from "@avazal/harnesses/schema/agent-rejected";
import { Captain } from "@avazal/harnesses/schema/harness";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import {
  AuthorizeInput,
  ConnectInput,
  Connection,
  OAuthCallbackParams,
} from "../../agents/connections/connection";
import {
  AGENT_CHOICES_PATH,
  CONNECTIONS_PATH,
  OAUTH_CALLBACK_PATH,
  OAUTH_PATH,
} from "../../agents/connections/connections-api";
import {
  ConnectionNotFound,
  KeyNotRecognised,
  OAuthUnsupported,
} from "../../agents/runs/errors";
import { AgentConnectionId } from "../../agents/runs/ids";
import { AgentChoice } from "../../tasks/agent-claim";
import { Authentication } from "../authentication";

const ConnectionPath = Schema.Struct({ connectionId: AgentConnectionId });

export class AgentConnectionsApi extends HttpApiGroup.make("agentConnections")
  .add(
    HttpApiEndpoint.get("list", CONNECTIONS_PATH).addSuccess(
      Schema.Array(Connection)
    )
  )
  .add(
    HttpApiEndpoint.post("connect", CONNECTIONS_PATH)
      .setPayload(ConnectInput)
      .addSuccess(Connection, { status: 201 })
      .addError(KeyNotRecognised)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.post("authorize", OAUTH_PATH)
      .setPayload(AuthorizeInput)
      .addSuccess(Schema.Struct({ url: Schema.String }))
      .addError(OAuthUnsupported)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.get("callback", OAUTH_CALLBACK_PATH)
      .setUrlParams(OAuthCallbackParams)
      .addSuccess(HttpApiSchema.Empty(302))
  )
  .add(
    HttpApiEndpoint.get(
      "captains",
      `${CONNECTIONS_PATH}/:connectionId/captains`
    )
      .setPath(ConnectionPath)
      .setUrlParams(Schema.Struct({ targetId: Schema.String }))
      .addSuccess(Schema.Array(Captain))
      .addError(ConnectionNotFound)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.get("choices", AGENT_CHOICES_PATH).addSuccess(
      Schema.Array(AgentChoice)
    )
  )
  .add(
    HttpApiEndpoint.del("remove", `${CONNECTIONS_PATH}/:connectionId`)
      .setPath(ConnectionPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(ConnectionNotFound)
  )
  .middleware(Authentication) {}
