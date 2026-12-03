import {
  ReadAllResponse,
  type ReadRequest,
} from "@avazal/schema/chat/api/realtime";
import {
  type MessageActionRequest,
  type RecordSentRequest,
  ScheduledMessage,
  ScheduleMessageRequest,
  type SendMessageRequest,
} from "@avazal/schema/chat/api/write";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import { UploadedFile } from "@avazal/schema/chat/messages/uploaded-file";
import { Schema } from "effect";
import {
  conversationPath,
  messagePath,
  workspacePath,
} from "@/chat/api/chat-http";
import { jsonBody, request, requestJson } from "@/lib/network/api";
import { xhrUpload } from "@/lib/storage/xhr-upload";
import { operationRequest } from "./operation-request";

const decodeScheduled = Schema.decodeUnknownSync(ScheduledMessage);
const decodeUploaded = Schema.decodeUnknownSync(UploadedFile);

export type SendBody = Partial<SendMessageRequest> & {
  readonly content: RichText;
};

const encodeSchedule = Schema.encodeSync(ScheduleMessageRequest);

/* Browsers cap in-flight keepalive bodies at 64 KB; larger sends stay ordinary. */
const KEEPALIVE_LIMIT_BYTES = 60_000;

const surviveUnload = (init: RequestInit): RequestInit =>
  typeof init.body === "string" &&
  new Blob([init.body]).size <= KEEPALIVE_LIMIT_BYTES
    ? { ...init, keepalive: true }
    : init;

export const sendMessage = async (
  conversationId: ConversationId,
  body: SendBody
) =>
  requestJson(
    ChatMessage,
    `${conversationPath(conversationId)}/messages`,
    surviveUnload(jsonBody("POST", body))
  );

export const recordSentMessage = async (
  conversationId: ConversationId,
  body: RecordSentRequest
) =>
  requestJson(
    ChatMessage,
    `${conversationPath(conversationId)}/messages/sent`,
    jsonBody("POST", body)
  );

export type ScheduleBody = Omit<
  ScheduleMessageRequest,
  "broadcast" | "fileIds"
> &
  Partial<Pick<ScheduleMessageRequest, "broadcast" | "fileIds">>;

export const scheduleMessage = (
  conversationId: ConversationId,
  body: ScheduleBody
) =>
  operationRequest(
    `${conversationPath(conversationId)}/scheduled`,
    "POST",
    encodeSchedule({ broadcast: false, fileIds: [], ...body }),
    decodeScheduled
  );

export const fetchScheduled = async (workspaceId: ChatWorkspaceId) =>
  requestJson(
    Schema.Array(ScheduledMessage),
    `${workspacePath(workspaceId)}/scheduled`
  );

export const cancelScheduled = async (
  conversationId: ConversationId,
  scheduledId: ExternalId
) => {
  await operationRequest(
    `${conversationPath(conversationId)}/scheduled/${encodeURIComponent(scheduledId)}`,
    "DELETE",
    null,
    () => undefined
  );
};

export const editMessage = async (
  conversationId: ConversationId,
  messageId: ExternalId,
  content: RichText
) =>
  requestJson(
    ChatMessage,
    messagePath(conversationId, messageId),
    jsonBody("PATCH", { content })
  );

export const deleteMessage = async (
  conversationId: ConversationId,
  messageId: ExternalId
) => {
  await request(messagePath(conversationId, messageId), { method: "DELETE" });
};

export const setReaction = async (
  conversationId: ConversationId,
  messageId: ExternalId,
  emoji: string,
  on: boolean
) => {
  await request(
    `${messagePath(conversationId, messageId)}/reactions/${encodeURIComponent(emoji)}`,
    { method: on ? "PUT" : "DELETE" }
  );
};

export const setPinned = async (
  conversationId: ConversationId,
  messageId: ExternalId,
  pinned: boolean
) => {
  await request(`${messagePath(conversationId, messageId)}/pin`, {
    method: pinned ? "PUT" : "DELETE",
  });
};

export const forwardMessage = async (
  conversationId: ConversationId,
  messageId: ExternalId,
  target: ConversationId,
  note: RichText | null
) =>
  requestJson(
    ChatMessage,
    `${messagePath(conversationId, messageId)}/forward`,
    jsonBody("POST", { conversationId: target, note })
  );

export const runMessageAction = async (
  conversationId: ConversationId,
  messageId: ExternalId,
  action: MessageActionRequest
) => {
  await request(
    `${messagePath(conversationId, messageId)}/actions`,
    jsonBody("POST", action)
  );
};

export const markRead = async (body: ReadRequest) => {
  await request("/v1/realtime/read", jsonBody("POST", body));
};

export const markWorkspaceRead = (workspaceId: ChatWorkspaceId) =>
  requestJson(
    ReadAllResponse,
    "/v1/realtime/read-all",
    jsonBody("POST", { workspaceId })
  );

export interface UploadOptions {
  readonly onProgress?: (fraction: number) => void;
  readonly snippetType?: string;
  readonly title?: string;
}

const IGNORE_PROGRESS = () => undefined;

export const uploadFile = async (
  workspaceId: ChatWorkspaceId,
  file: Blob,
  name: string,
  options: UploadOptions = {}
) => {
  const form = new FormData();
  form.append("file", file, name);
  if (options.title !== undefined) {
    form.append("title", options.title);
  }
  if (options.snippetType !== undefined) {
    form.append("snippetType", options.snippetType);
  }
  return decodeUploaded(
    await xhrUpload({
      body: form,
      method: "POST",
      onProgress: options.onProgress ?? IGNORE_PROGRESS,
      url: `${workspacePath(workspaceId)}/files`,
    })
  );
};
