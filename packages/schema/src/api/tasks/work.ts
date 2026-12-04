import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import {
  GithubCandidate,
  GithubConnectStart,
  GithubConnectStatus,
  GithubInstallState,
  GithubRepositoryChoice,
  GithubSetupParams,
  MergeRule,
  MergeRuleUpdate,
  WorkArchive,
  WorkArchiveUpdate,
  WorkItemPath,
  WorkItemScope,
} from "../../tasks/work";
import {
  AutomaticWorkCompletion,
  WorkCompletion,
  WorkCompletionRequest,
  WorkCompletionStatus,
} from "../../tasks/work-completion";
import { WorkItemDetail } from "../../tasks/work-detail";
import { Authentication } from "../authentication";

export class GithubWorkApi extends HttpApiGroup.make("githubWork")
  .add(
    HttpApiEndpoint.get("status", "/v1/work/connections/github")
      .addSuccess(GithubConnectStatus)
      .middleware(Authentication)
  )
  .add(
    HttpApiEndpoint.get("candidates", "/v1/work/connections/github/candidates")
      .addSuccess(Schema.Array(GithubCandidate))
      .middleware(Authentication)
  )
  .add(
    HttpApiEndpoint.get(
      "repositories",
      "/v1/work/connections/github/repositories"
    )
      .addSuccess(Schema.Array(GithubRepositoryChoice))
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
    HttpApiEndpoint.get("detail", "/v1/work/items/:id")
      .setPath(WorkItemPath)
      .setUrlParams(WorkItemScope)
      .addSuccess(WorkItemDetail)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.ServiceUnavailable)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put("setMergeRule", "/v1/work/items/:id/merge-rule")
      .setPath(WorkItemPath)
      .setPayload(MergeRuleUpdate)
      .addSuccess(MergeRule)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put("setArchived", "/v1/work/items/:id/archive")
      .setPath(WorkItemPath)
      .setPayload(WorkArchiveUpdate)
      .addSuccess(WorkArchive)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.get("completion", "/v1/work/items/:id/completion")
      .setPath(WorkItemPath)
      .setUrlParams(WorkItemScope)
      .addSuccess(WorkCompletionStatus)
      .addError(HttpApiError.NotFound)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put("complete", "/v1/work/items/:id/completion")
      .setPath(WorkItemPath)
      .setPayload(WorkCompletionRequest)
      .addSuccess(WorkCompletion, { status: 202 })
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Conflict)
      .addError(ChatRejected)
  )
  .add(
    HttpApiEndpoint.put("automaticCompletion", "/v1/work/completion/automatic")
      .setPayload(AutomaticWorkCompletion)
      .addSuccess(AutomaticWorkCompletion)
      .addError(HttpApiError.Forbidden)
  )
  .middleware(Authentication) {}
