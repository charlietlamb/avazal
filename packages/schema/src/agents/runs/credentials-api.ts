import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../principal";
import { AgentRejected, CredentialNotFound, KeyNotRecognised } from "./errors";
import { Captain, HarnessId, Target } from "./harness";
import { AgentCredentialId } from "./ids";

export const CredentialStatus = Schema.Literal("ok", "broken");
export type CredentialStatus = typeof CredentialStatus.Type;

export const CredentialView = Schema.Struct({
  id: AgentCredentialId,
  harness: HarnessId,
  label: Schema.String,
  principal: Schema.String,
  hint: Schema.String,
  shared: Schema.Boolean,
  mine: Schema.Boolean,
  status: CredentialStatus,
  targets: Schema.Array(Target),
  createdAt: Schema.Date,
});
export type CredentialView = typeof CredentialView.Type;

export const KEY_MIN_LENGTH = 8;

export const ConnectCredential = Schema.Struct({
  key: Schema.Trim.pipe(
    Schema.minLength(KEY_MIN_LENGTH),
    Schema.maxLength(512)
  ),
  shared: Schema.Boolean,
});
export type ConnectCredential = typeof ConnectCredential.Type;

export const CREDENTIALS_PATH = "/v1/agents/credentials";

export const captainsPath = (credentialId: AgentCredentialId) =>
  `${CREDENTIALS_PATH}/${encodeURIComponent(credentialId)}/captains`;

const CredentialPath = Schema.Struct({ credentialId: AgentCredentialId });

export class AgentCredentialsApi extends HttpApiGroup.make("agentCredentials")
  .add(
    HttpApiEndpoint.get("list", CREDENTIALS_PATH).addSuccess(
      Schema.Array(CredentialView)
    )
  )
  .add(
    HttpApiEndpoint.post("connect", CREDENTIALS_PATH)
      .setPayload(ConnectCredential)
      .addSuccess(CredentialView, { status: 201 })
      .addError(KeyNotRecognised)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.get(
      "captains",
      `${CREDENTIALS_PATH}/:credentialId/captains`
    )
      .setPath(CredentialPath)
      .setUrlParams(Schema.Struct({ targetId: Schema.String }))
      .addSuccess(Schema.Array(Captain))
      .addError(CredentialNotFound)
      .addError(AgentRejected)
  )
  .add(
    HttpApiEndpoint.del("remove", `${CREDENTIALS_PATH}/:credentialId`)
      .setPath(CredentialPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(CredentialNotFound)
  )
  .middleware(Authentication) {}
