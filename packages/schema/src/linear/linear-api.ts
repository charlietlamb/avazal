import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import { ChatMessage } from "../chat/messages/message";
import {
  TaskCommentCreate,
  TaskComments,
  TaskCommentsQuery,
} from "../tasks/comments";
import { Task, TaskValueUpdate } from "../tasks/tasks";
import {
  LinearComment,
  LinearCommentCreate,
  LinearCommentPage,
  LinearIssue,
  LinearIssueKey,
  LinearIssuePage,
  LinearIssueUpdate,
  LinearTeam,
  LinearView,
  LinearWorkspace,
} from "./linear";
import {
  LinearSourceSummary,
  LinearTaskCreate,
  LinearTaskSource,
} from "./linear-tasks";

export const LinearConnectionStatus = Schema.Struct({
  configured: Schema.Boolean,
  workspace: Schema.NullOr(LinearWorkspace.pick("name", "urlKey")),
});
export type LinearConnectionStatus = typeof LinearConnectionStatus.Type;

export const LinearCallbackParams = Schema.Struct({
  state: Schema.UUID,
  code: Schema.optional(
    Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(512))
  ),
});

const Id = Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(64));

/* Neither team nor view lists the viewer's own issues. */
export const LinearIssuesQuery = Schema.Struct({
  team: Schema.optional(Id),
  view: Schema.optional(Id),
  cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(256))),
});
export type LinearIssuesQuery = typeof LinearIssuesQuery.Type;

const connection = "/v1/linear/connection";
const IssuePath = Schema.Struct({ key: LinearIssueKey });

export class LinearConnectionApi extends HttpApiGroup.make("linearConnection")
  .add(
    HttpApiEndpoint.get("status", connection).addSuccess(LinearConnectionStatus)
  )
  .add(
    HttpApiEndpoint.post("connect", connection).addSuccess(
      Schema.Struct({ next: Schema.String })
    )
  )
  .add(
    HttpApiEndpoint.get("callback", `${connection}/callback`)
      .setUrlParams(LinearCallbackParams)
      .addSuccess(HttpApiSchema.Empty(302))
  )
  .add(HttpApiEndpoint.del("disconnect", connection))
  .addError(HttpApiError.BadRequest)
  .addError(HttpApiError.Forbidden)
  .addError(HttpApiError.Conflict)
  .addError(HttpApiError.ServiceUnavailable)
  .middleware(Authentication) {}

export class LinearApi extends HttpApiGroup.make("linear")
  .add(
    HttpApiEndpoint.get("teams", "/v1/linear/teams").addSuccess(
      Schema.Array(LinearTeam)
    )
  )
  .add(
    HttpApiEndpoint.get("views", "/v1/linear/views").addSuccess(
      Schema.Array(LinearView)
    )
  )
  .add(
    HttpApiEndpoint.get("issues", "/v1/linear/issues")
      .setUrlParams(LinearIssuesQuery)
      .addSuccess(LinearIssuePage)
  )
  .add(
    HttpApiEndpoint.get("issue", "/v1/linear/issues/:key")
      .setPath(IssuePath)
      .addSuccess(LinearIssue)
  )
  .add(
    HttpApiEndpoint.patch("update", "/v1/linear/issues/:key")
      .setPath(IssuePath)
      .setPayload(LinearIssueUpdate)
      .addSuccess(LinearIssue)
  )
  .add(
    HttpApiEndpoint.get("comments", "/v1/linear/issues/:key/comments")
      .setPath(IssuePath)
      .setUrlParams(
        Schema.Struct({
          cursor: Schema.optional(Schema.String.pipe(Schema.maxLength(256))),
        })
      )
      .addSuccess(LinearCommentPage)
  )
  .add(
    HttpApiEndpoint.post("comment", "/v1/linear/issues/:key/comments")
      .setPath(IssuePath)
      .setPayload(LinearCommentCreate)
      .addSuccess(LinearComment)
  )
  .addError(HttpApiError.BadRequest)
  .addError(HttpApiError.NotFound)
  .addError(HttpApiError.Forbidden)
  .addError(HttpApiError.ServiceUnavailable)
  .middleware(Authentication) {}

const TaskPath = Schema.Struct({ key: LinearIssueKey });

export class LinearTasksApi extends HttpApiGroup.make("linearTasks")
  .add(
    HttpApiEndpoint.get("sources", "/v1/linear/sources").addSuccess(
      Schema.Array(LinearSourceSummary)
    )
  )
  .add(
    HttpApiEndpoint.get("source", "/v1/linear/tasks")
      .setUrlParams(LinearIssuesQuery.pick("team", "view"))
      .addSuccess(LinearTaskSource)
  )
  .add(
    HttpApiEndpoint.post("create", "/v1/linear/tasks")
      .setPayload(LinearTaskCreate)
      .addSuccess(Task)
  )
  .add(
    HttpApiEndpoint.patch("update", "/v1/linear/tasks/:key")
      .setPath(TaskPath)
      .setPayload(TaskValueUpdate)
      .addSuccess(Task)
  )
  .add(
    HttpApiEndpoint.get("comments", "/v1/linear/tasks/:key/comments")
      .setPath(TaskPath)
      .setUrlParams(TaskCommentsQuery)
      .addSuccess(TaskComments)
  )
  .add(
    HttpApiEndpoint.post("comment", "/v1/linear/tasks/:key/comments")
      .setPath(TaskPath)
      .setPayload(TaskCommentCreate)
      .addSuccess(ChatMessage)
  )
  .addError(HttpApiError.BadRequest)
  .addError(HttpApiError.NotFound)
  .addError(HttpApiError.Forbidden)
  .addError(HttpApiError.ServiceUnavailable)
  .middleware(Authentication) {}

export class LinearWebhooksApi extends HttpApiGroup.make("linearWebhooks").add(
  HttpApiEndpoint.post("events", "/webhooks/linear/events")
    .addSuccess(HttpApiSchema.Empty(200))
    .addError(HttpApiError.Unauthorized)
    .addError(HttpApiError.BadRequest)
    .addError(HttpApiError.ServiceUnavailable)
) {}
