import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import { AgentPick } from "../../tasks/agent-claim";
import { Task, TaskField } from "../../tasks/tasks";
import { TodoActivityPage, TodoActivityQuery } from "../../tasks/todo-activity";
import {
  AgentFieldExists,
  ClaimHeld,
  FieldForbidden,
  FieldNameTaken,
  FieldNotFound,
  FieldReadOnly,
  FieldTypeLocked,
  IdentityRequired,
  NewTodoField,
  SlackColumnNotFound,
  SlackSyncUnavailable,
  TodoFieldId,
  TodoFieldPatch,
  TodoFieldSlack,
  TodoFieldViews,
} from "../../tasks/todo-fields";
import { Authentication } from "../authentication";
import { FilePath, ListItemPath } from "./surfaces";

const FieldPath = Schema.Struct({ ...FilePath.fields, fieldId: TodoFieldId });
const AnyFieldPath = Schema.Struct({
  ...FilePath.fields,
  fieldId: Schema.String,
});

const LIST = "/v1/chat/conversations/:conversationId/lists/:fileId";
const FIELDS = `${LIST}/fields`;
const FIELD = `${FIELDS}/:fieldId`;

export class ChatListFieldsApi extends HttpApiGroup.make("chatListFields")
  .add(
    HttpApiEndpoint.post("createField", FIELDS)
      .setPath(FilePath)
      .setPayload(NewTodoField)
      .addSuccess(TaskField, { status: 201 })
      .addError(FieldNameTaken)
      .addError(AgentFieldExists)
  )
  .add(
    HttpApiEndpoint.patch("updateField", FIELD)
      .setPath(AnyFieldPath)
      .setPayload(TodoFieldPatch)
      .addSuccess(TaskField)
      .addError(FieldNotFound)
      .addError(FieldNameTaken)
      .addError(FieldTypeLocked)
      .addError(FieldForbidden)
      .addError(AgentFieldExists)
      .addError(SlackColumnNotFound)
      .addError(SlackSyncUnavailable)
  )
  .add(
    HttpApiEndpoint.del("deleteField", FIELD)
      .setPath(AnyFieldPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(FieldNotFound)
      .addError(FieldForbidden)
  )
  .add(
    HttpApiEndpoint.post("syncFieldToSlack", `${FIELD}/slack`)
      .setPath(FieldPath)
      .setPayload(TodoFieldSlack)
      .addSuccess(TaskField)
      .addError(FieldNotFound)
      .addError(FieldForbidden)
      .addError(SlackColumnNotFound)
      .addError(SlackSyncUnavailable)
  )
  .add(
    HttpApiEndpoint.put("setFieldViews", `${FIELD}/views`)
      .setPath(FieldPath)
      .setPayload(TodoFieldViews)
      .addSuccess(TaskField)
      .addError(FieldNotFound)
  )
  .add(
    HttpApiEndpoint.put("pickAgent", `${LIST}/items/:itemId/agent`)
      .setPath(ListItemPath)
      .setPayload(AgentPick)
      .addSuccess(Task)
      .addError(FieldNotFound)
      .addError(FieldReadOnly)
      .addError(ClaimHeld)
      .addError(IdentityRequired)
  )
  .add(
    HttpApiEndpoint.get("todoActivity", `${LIST}/items/:itemId/activity`)
      .setPath(ListItemPath)
      .setUrlParams(TodoActivityQuery)
      .addSuccess(TodoActivityPage)
  )
  .add(
    HttpApiEndpoint.post(
      "agentHeartbeat",
      `${LIST}/items/:itemId/agent/heartbeat`
    )
      .setPath(ListItemPath)
      .addError(IdentityRequired)
  )
  .addError(HttpApiError.NotFound)
  .addError(ChatRejected)
  .middleware(Authentication) {}
