import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../principal";
import { CreateAgentKey, CreatedAgentKey } from "./agent-keys";
import {
  AgentIdentity,
  AgentIdentityId,
  IdentityDraft,
  IdentityPatch,
  IdentityPicture,
  PICTURES_PATH,
} from "./identity";

export class IdentityNotFound extends Schema.TaggedError<IdentityNotFound>()(
  "IdentityNotFound",
  { message: Schema.String },
  HttpApiSchema.annotations({ status: 404 })
) {}

export class HandleTaken extends Schema.TaggedError<HandleTaken>()(
  "HandleTaken",
  { field: Schema.Literal("name", "handle"), message: Schema.String },
  HttpApiSchema.annotations({ status: 409 })
) {}

const IdentityPath = Schema.Struct({ identityId: AgentIdentityId });
const ROOT = "/v1/agents/identities";

export class AgentIdentitiesApi extends HttpApiGroup.make("agentIdentities")
  .add(
    HttpApiEndpoint.get("list", ROOT).addSuccess(Schema.Array(AgentIdentity))
  )
  .add(
    HttpApiEndpoint.post("create", ROOT)
      .setPayload(IdentityDraft)
      .addSuccess(AgentIdentity, { status: 201 })
      .addError(HandleTaken)
  )
  .add(
    HttpApiEndpoint.patch("update", `${ROOT}/:identityId`)
      .setPath(IdentityPath)
      .setPayload(IdentityPatch)
      .addSuccess(AgentIdentity)
      .addError(IdentityNotFound)
      .addError(HandleTaken)
  )
  .add(
    HttpApiEndpoint.del("remove", `${ROOT}/:identityId`)
      .setPath(IdentityPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(IdentityNotFound)
  )
  .add(
    HttpApiEndpoint.post("createKey", `${ROOT}/:identityId/keys`)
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
