import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../chat/api/chat";
import { Authentication } from "../principal";
import {
  GithubConnectStart,
  GithubConnectStatus,
  GithubInstallState,
  GithubSetupParams,
  MergeRule,
  MergeRuleUpdate,
  WorkItemId,
} from "./work";

export class GithubWorkApi extends HttpApiGroup.make("githubWork")
  .add(
    HttpApiEndpoint.get("status", "/v1/work/connections/github")
      .addSuccess(GithubConnectStatus)
      .middleware(Authentication)
  )
  .add(
    HttpApiEndpoint.post("begin", "/v1/work/connections/github")
      .addSuccess(GithubConnectStart)
      .middleware(Authentication)
  )
  .add(
    HttpApiEndpoint.get("install", "/v1/work/connections/github/install")
      .setUrlParams(GithubInstallState)
      .addSuccess(HttpApiSchema.Empty(302))
      .middleware(Authentication)
  )
  .add(
    HttpApiEndpoint.get("setup", "/v1/work/connections/github/setup")
      .setUrlParams(GithubSetupParams)
      .addSuccess(HttpApiSchema.Empty(302))
  )
  .add(
    HttpApiEndpoint.get("confirm", "/v1/work/connections/github/confirm")
      .setUrlParams(GithubSetupParams)
      .addSuccess(HttpApiSchema.Empty(302))
      .middleware(Authentication)
  )
  .addError(HttpApiError.Forbidden)
  .addError(HttpApiError.Conflict)
  .addError(HttpApiError.ServiceUnavailable) {}

export class WorkApi extends HttpApiGroup.make("work")
  .add(
    HttpApiEndpoint.put("setMergeRule", "/v1/work/items/:id/merge-rule")
      .setPath(Schema.Struct({ id: WorkItemId }))
      .setPayload(MergeRuleUpdate)
      .addSuccess(MergeRule)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .middleware(Authentication) {}
