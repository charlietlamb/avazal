import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatMessage } from "../chat/messages/message";
import {
  LinearIssue,
  LinearIssueKey,
  LinearTeam,
  LinearView,
} from "../linear/linear";
import {
  LinearCallbackParams,
  LinearConnectionStatus,
  LinearSourceQuery,
} from "../linear/linear-api";
import { LinearTaskCreate, LinearTaskSource } from "../linear/linear-tasks";
import {
  TaskCommentCreate,
  TaskComments,
  TaskCommentsQuery,
} from "../tasks/comments";
import { Task, TaskValueUpdate } from "../tasks/tasks";
import { Authentication } from "./authentication";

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
    HttpApiEndpoint.get("issue", "/v1/linear/issues/:key")
      .setPath(IssuePath)
      .addSuccess(LinearIssue)
  )
  .addError(HttpApiError.BadRequest)
  .addError(HttpApiError.NotFound)
  .addError(HttpApiError.Forbidden)
  .addError(HttpApiError.ServiceUnavailable)
  .middleware(Authentication) {}

export class LinearTasksApi extends HttpApiGroup.make("linearTasks")
  .add(
    HttpApiEndpoint.get("source", "/v1/linear/tasks")
      .setUrlParams(LinearSourceQuery)
      .addSuccess(LinearTaskSource)
  )
  .add(
    HttpApiEndpoint.post("create", "/v1/linear/tasks")
      .setPayload(LinearTaskCreate)
      .addSuccess(Task)
  )
  .add(
    HttpApiEndpoint.patch("update", "/v1/linear/tasks/:key")
      .setPath(IssuePath)
      .setPayload(TaskValueUpdate)
      .addSuccess(Task)
  )
  .add(
    HttpApiEndpoint.get("comments", "/v1/linear/tasks/:key/comments")
      .setPath(IssuePath)
      .setUrlParams(TaskCommentsQuery)
      .addSuccess(TaskComments)
  )
  .add(
    HttpApiEndpoint.post("comment", "/v1/linear/tasks/:key/comments")
      .setPath(IssuePath)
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
