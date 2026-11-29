import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../authentication";
import {
  AgentRejected,
  ConnectionNotFound,
  KeyNotRecognised,
  OAuthUnsupported,
} from "../runs/errors";
import { Captain } from "../runs/harness";
import { AgentConnectionId } from "../runs/ids";
import {
  AuthorizeInput,
  ConnectInput,
  Connection,
  OAuthCallbackParams,
} from "./connection";

export const CONNECTIONS_PATH = "/v1/agents/connections";
export const OAUTH_PATH = `${CONNECTIONS_PATH}/oauth`;
export const OAUTH_CALLBACK_PATH = `${OAUTH_PATH}/callback`;

export const captainsPath = (connectionId: AgentConnectionId) =>
  `${CONNECTIONS_PATH}/${encodeURIComponent(connectionId)}/captains`;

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
    HttpApiEndpoint.del("remove", `${CONNECTIONS_PATH}/:connectionId`)
      .setPath(ConnectionPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(ConnectionNotFound)
  )
  .middleware(Authentication) {}
