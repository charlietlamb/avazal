import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";
import { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import {
  type TaskCommentAttempt,
  TaskCommentCreate,
  TaskComments,
  TaskCommentThread,
} from "@avazal/schema/tasks/comments";
import {
  Task,
  TaskCreate,
  TaskFilesAttach,
  TaskSource,
  TaskValueUpdate,
  TaskView,
} from "@avazal/schema/tasks/tasks";
import { TodoActivityPage } from "@avazal/schema/tasks/todo-activity";
import {
  MergeRule,
  type MergeRuleUpdate,
  WorkArchive,
  type WorkArchiveUpdate,
  type WorkItemId,
} from "@avazal/schema/tasks/work";
import { Schema } from "effect";
import { jsonBody, request, requestJson } from "@/lib/network/api";

const encodeCreate = Schema.encodeSync(TaskCreate);
const encodeUpdate = Schema.encodeSync(TaskValueUpdate);
const encodeAttach = Schema.encodeSync(TaskFilesAttach);
const encodeView = Schema.encodeSync(TaskView);
const encodeComment = Schema.encodeSync(TaskCommentCreate);
const encodeThread = Schema.encodeSync(TaskCommentThread);

export const listPath = (conversationId: ConversationId, fileId: ExternalId) =>
  `/v1/chat/conversations/${conversationId}/lists/${encodeURIComponent(fileId)}`;

export const itemPath = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId
) => `${listPath(conversationId, fileId)}/items/${encodeURIComponent(itemId)}`;

export const setMergeRule = (id: WorkItemId, update: MergeRuleUpdate) =>
  requestJson(
    MergeRule,
    `/v1/work/items/${id}/merge-rule`,
    jsonBody("PUT", update)
  );

export const setArchived = (id: WorkItemId, update: WorkArchiveUpdate) =>
  requestJson(
    WorkArchive,
    `/v1/work/items/${id}/archive`,
    jsonBody("PUT", update)
  );

export const fetchTodoActivity = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  cursor: string | undefined,
  signal?: AbortSignal
) =>
  requestJson(
    TodoActivityPage,
    `${itemPath(conversationId, fileId, itemId)}/activity${
      cursor === undefined ? "" : `?cursor=${encodeURIComponent(cursor)}`
    }`,
    { signal }
  );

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

export const deleteTask = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId
): Promise<void> => {
  await request(itemPath(conversationId, fileId, itemId), { method: "DELETE" });
};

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

export const attachTaskFiles = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  attach: TaskFilesAttach
) =>
  requestJson(
    Task,
    `${itemPath(conversationId, fileId, itemId)}/files`,
    jsonBody("POST", encodeAttach(attach))
  );

const viewPath = (
  conversationId: ConversationId,
  fileId: ExternalId,
  viewId: string
) =>
  `${listPath(conversationId, fileId)}/view?view=${encodeURIComponent(viewId)}`;

export const fetchTaskView = (
  conversationId: ConversationId,
  fileId: ExternalId,
  viewId: string,
  signal?: AbortSignal
) =>
  requestJson(TaskView, viewPath(conversationId, fileId, viewId), { signal });

export const saveTaskView = (
  conversationId: ConversationId,
  fileId: ExternalId,
  viewId: string,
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
  signal?: AbortSignal,
  cursor?: string
) =>
  requestJson(
    TaskComments,
    `${itemPath(conversationId, fileId, itemId)}/comments${cursor === undefined ? "" : `?${new URLSearchParams({ cursor })}`}`,
    {
      signal,
    }
  );

export const commentOnTask = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  content: RichText,
  attempt: TaskCommentAttempt
) =>
  requestJson(
    ChatMessage,
    `${itemPath(conversationId, fileId, itemId)}/comments`,
    jsonBody("POST", encodeComment({ content, ...attempt }))
  );

export const postTaskCommentThread = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  thread: TaskCommentThread,
  signal?: AbortSignal
) =>
  requestJson(
    TaskComments,
    `${itemPath(conversationId, fileId, itemId)}/comments/thread`,
    { ...jsonBody("POST", encodeThread(thread)), signal }
  );
