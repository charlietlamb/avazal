import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import { TaskField } from "../../tasks/tasks";
import {
  AgentFieldExists,
  FieldForbidden,
  FieldNameTaken,
  FieldNotFound,
  FieldTypeLocked,
  NewTodoField,
  TodoFieldId,
  TodoFieldPatch,
  TodoFieldViews,
} from "../../tasks/todo-fields";
import { Authentication } from "../authentication";
import { FilePath } from "./surfaces";

const FieldPath = Schema.Struct({ ...FilePath.fields, fieldId: TodoFieldId });

const FIELDS = "/v1/chat/conversations/:conversationId/lists/:fileId/fields";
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
      .setPath(FieldPath)
      .setPayload(TodoFieldPatch)
      .addSuccess(TaskField)
      .addError(FieldNotFound)
      .addError(FieldNameTaken)
      .addError(FieldTypeLocked)
      .addError(FieldForbidden)
      .addError(AgentFieldExists)
  )
  .add(
    HttpApiEndpoint.del("deleteField", FIELD)
      .setPath(FieldPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(FieldNotFound)
      .addError(FieldForbidden)
  )
  .add(
    HttpApiEndpoint.put("setFieldViews", `${FIELD}/views`)
      .setPath(FieldPath)
      .setPayload(TodoFieldViews)
      .addSuccess(TaskField)
      .addError(FieldNotFound)
  )
  .addError(HttpApiError.NotFound)
  .addError(ChatRejected)
  .middleware(Authentication) {}
