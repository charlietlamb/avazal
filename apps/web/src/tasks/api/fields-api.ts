import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { TaskField } from "@avazal/schema/tasks/tasks";
import {
  NewTodoField,
  TodoFieldPatch,
  TodoFieldViews,
  type TodoFieldVisibility,
} from "@avazal/schema/tasks/todo-fields";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";
import { listPath } from "@/tasks/api/tasks-api";

const encodeField = Schema.encodeSync(NewTodoField);
const encodePatch = Schema.encodeSync(TodoFieldPatch);
const encodeViews = Schema.encodeSync(TodoFieldViews);

const fieldsPath = (conversationId: ConversationId, fileId: ExternalId) =>
  `${listPath(conversationId, fileId)}/fields`;

const fieldPath = (
  conversationId: ConversationId,
  fileId: ExternalId,
  fieldId: string
) => `${fieldsPath(conversationId, fileId)}/${encodeURIComponent(fieldId)}`;

export const createField = (
  conversationId: ConversationId,
  fileId: ExternalId,
  field: NewTodoField
) =>
  requestJson(
    TaskField,
    fieldsPath(conversationId, fileId),
    jsonBody("POST", encodeField(field))
  );

export const updateField = (
  conversationId: ConversationId,
  fileId: ExternalId,
  fieldId: string,
  patch: TodoFieldPatch
) =>
  requestJson(
    TaskField,
    fieldPath(conversationId, fileId, fieldId),
    jsonBody("PATCH", encodePatch(patch))
  );

export const deleteField = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  fieldId: string
): Promise<void> => {
  await request(fieldPath(conversationId, fileId, fieldId), {
    method: "DELETE",
  });
};

export const syncFieldToSlack = (
  conversationId: ConversationId,
  fileId: ExternalId,
  fieldId: string,
  columnId?: string
) =>
  requestJson(
    TaskField,
    `${fieldPath(conversationId, fileId, fieldId)}/slack`,
    jsonBody("POST", columnId === undefined ? {} : { columnId })
  );

export const setFieldViews = (
  conversationId: ConversationId,
  fileId: ExternalId,
  fieldId: string,
  views: readonly TodoFieldVisibility[]
) =>
  requestJson(
    TaskField,
    `${fieldPath(conversationId, fileId, fieldId)}/views`,
    jsonBody("PUT", encodeViews({ views }))
  );
