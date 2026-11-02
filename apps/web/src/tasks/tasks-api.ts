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
import { jsonBody, request } from "@/mail/mail-api";

const decodeSource = Schema.decodeUnknownSync(TaskSource);
const decodeTask = Schema.decodeUnknownSync(Task);
const decodeView = Schema.decodeUnknownSync(TaskView);
const encodeCreate = Schema.encodeSync(TaskCreate);
const encodeUpdate = Schema.encodeSync(TaskValueUpdate);
const encodeView = Schema.encodeSync(TaskView);
const decodeComments = Schema.decodeUnknownSync(TaskComments);
const decodeComment = Schema.decodeUnknownSync(ChatMessage);
const encodeComment = Schema.encodeSync(TaskCommentCreate);

const json = async (path: string, init?: RequestInit) =>
  (await request(path, init)).json();

const listPath = (conversationId: ConversationId, fileId: ExternalId) =>
  `/v1/chat/conversations/${conversationId}/lists/${encodeURIComponent(fileId)}`;

const itemPath = (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId
) => `${listPath(conversationId, fileId)}/items/${encodeURIComponent(itemId)}`;

export const fetchTasks = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) => decodeSource(await json(listPath(conversationId, fileId), { signal }));

export const createTask = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  create: TaskCreate
) =>
  decodeTask(
    await json(
      `${listPath(conversationId, fileId)}/items`,
      jsonBody("POST", encodeCreate(create))
    )
  );

export const updateTask = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  update: TaskValueUpdate
) =>
  decodeTask(
    await json(
      itemPath(conversationId, fileId, itemId),
      jsonBody("PATCH", encodeUpdate(update))
    )
  );

export const fetchTaskView = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  signal?: AbortSignal
) =>
  decodeView(
    await json(`${listPath(conversationId, fileId)}/view`, { signal })
  );

export const saveTaskView = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  view: TaskView
) =>
  decodeView(
    await json(
      `${listPath(conversationId, fileId)}/view`,
      jsonBody("PUT", encodeView(view))
    )
  );

export const fetchTaskComments = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  signal?: AbortSignal
) =>
  decodeComments(
    await json(`${itemPath(conversationId, fileId, itemId)}/comments`, {
      signal,
    })
  );

export const commentOnTask = async (
  conversationId: ConversationId,
  fileId: ExternalId,
  itemId: ExternalId,
  content: RichText
) =>
  decodeComment(
    await json(
      `${itemPath(conversationId, fileId, itemId)}/comments`,
      jsonBody("POST", encodeComment({ content }))
    )
  );
