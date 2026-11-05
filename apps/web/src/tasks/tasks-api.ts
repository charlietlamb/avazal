import type { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { TaskCommentCreate, TaskComments } from "@avazal/schema/task-comments";
import {
  Task,
  TaskCreate,
  TaskSource,
  TaskValueUpdate,
  TaskView,
} from "@avazal/schema/tasks";
import { Schema } from "effect";
import { jsonBody, requestJson } from "@/lib/api";

const encodeCreate = Schema.encodeSync(TaskCreate);
const encodeUpdate = Schema.encodeSync(TaskValueUpdate);
const encodeView = Schema.encodeSync(TaskView);
const encodeComment = Schema.encodeSync(TaskCommentCreate);

const listPath = (conversationId: ConversationId, fileId: ExternalId) =>
  `/v1/chat/conversations/${conversationId}/lists/${encodeURIComponent(fileId)}`;

const itemPath = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId
) => `${listPath(conversationId, fileId)}/items/${encodeURIComponent(itemId)}`;

export const fetchTasks = (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) => requestJson(TaskSource, listPath(conversationId, fileId), { signal });

export const createTask = (
  conversationId: ConversationId,
  fileId: ExternalId,
  create: TaskCreate
) =>
  requestJson(
    Task,
    `${listPath(conversationId, fileId)}/items`,
    jsonBody("POST", encodeCreate(create))
  );

export const updateTask = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  update: TaskValueUpdate
) =>
  requestJson(
    Task,
    itemPath(conversationId, fileId, itemId),
    jsonBody("PATCH", encodeUpdate(update))
  );

const viewPath = (
  conversationId: ConversationId,
  fileId: ExternalId,
  viewId: string | null
) =>
  `${listPath(conversationId, fileId)}/view${viewId === null ? "" : `?view=${encodeURIComponent(viewId)}`}`;

export const fetchTaskView = (
  conversationId: ConversationId,
  fileId: ExternalId,
  viewId: string | null,
  signal?: AbortSignal
) =>
  requestJson(TaskView, viewPath(conversationId, fileId, viewId), { signal });

export const saveTaskView = (
  conversationId: ConversationId,
  fileId: ExternalId,
  viewId: string | null,
  view: TaskView
) =>
  requestJson(
    TaskView,
    viewPath(conversationId, fileId, viewId),
    jsonBody("PUT", encodeView(view))
  );

export const fetchTaskComments = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  signal?: AbortSignal
) =>
  requestJson(
    TaskComments,
    `${itemPath(conversationId, fileId, itemId)}/comments`,
    {
      signal,
    }
  );

export const commentOnTask = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  content: RichText
) =>
  requestJson(
    ChatMessage,
    `${itemPath(conversationId, fileId, itemId)}/comments`,
    jsonBody("POST", encodeComment({ content }))
  );
