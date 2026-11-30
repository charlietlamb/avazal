import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { CreateAgentKey, CreatedAgentKey } from "../../agents/agent-keys";
import {
  AgentIdentity,
  AgentIdentityId,
  IdentityDraft,
  IdentityPatch,
  IdentityPicture,
  PICTURES_PATH,
} from "../../agents/identity";
import {
  HandleTaken,
  IDENTITIES_PATH,
  IdentityInvalid,
  IdentityNotFound,
} from "../../agents/identity-api";
import { BotStatus } from "../../agents/identity-posting";
import { Authentication } from "../authentication";

const IdentityPath = Schema.Struct({ identityId: AgentIdentityId });

export class AgentIdentitiesApi extends HttpApiGroup.make("agentIdentities")
  .add(
    HttpApiEndpoint.get("list", IDENTITIES_PATH).addSuccess(
      Schema.Array(AgentIdentity)
    )
  )
  .add(
    HttpApiEndpoint.post("create", IDENTITIES_PATH)
      .setPayload(IdentityDraft)
      .addSuccess(AgentIdentity, { status: 201 })
      .addError(HandleTaken)
      .addError(IdentityInvalid)
  )
  .add(
    HttpApiEndpoint.patch("update", `${IDENTITIES_PATH}/:identityId`)
      .setPath(IdentityPath)
      .setPayload(IdentityPatch)
      .addSuccess(AgentIdentity)
      .addError(IdentityNotFound)
      .addError(HandleTaken)
      .addError(IdentityInvalid)
  )
  .add(
    HttpApiEndpoint.del("remove", `${IDENTITIES_PATH}/:identityId`)
      .setPath(IdentityPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(IdentityNotFound)
  )
  .add(
    HttpApiEndpoint.get("bot", "/v1/agents/bot").addSuccess(
      Schema.Array(BotStatus)
    )
  )
  .add(
    HttpApiEndpoint.post("createKey", `${IDENTITIES_PATH}/:identityId/keys`)
      .setPath(IdentityPath)
      .setPayload(CreateAgentKey)
      .addSuccess(CreatedAgentKey, { status: 201 })
      .addError(IdentityNotFound)
  )
  .middleware(Authentication) {}

export class AgentPicturesApi extends HttpApiGroup.make("agentPictures").add(
  HttpApiEndpoint.get("render", `${PICTURES_PATH}/:picture`).setPath(
    Schema.Struct({ picture: IdentityPicture })
  )
) {}
