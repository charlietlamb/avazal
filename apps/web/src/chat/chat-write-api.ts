import {
  type MessageActionRequest,
  type ReadRequest,
  ScheduledMessage,
  type ScheduleMessageRequest,
  type SendMessageRequest,
  UploadedFile,
} from "@avazal/schema/chat-api";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import { TRACE_ID_HEADER } from "@avazal/schema/errors";
import { Schema } from "effect";
import { jsonBody, MailRequestError, request } from "@/mail/mail-api";
import { operationRequest } from "./operation-request";

const decodeMessage = Schema.decodeUnknownSync(ChatMessage);
const decodeScheduled = Schema.decodeUnknownSync(ScheduledMessage);
const decodeScheduledList = Schema.decodeUnknownSync(
  Schema.Array(ScheduledMessage)
);
const decodeUploaded = Schema.decodeUnknownSync(UploadedFile);
const decodeLink = Schema.decodeUnknownSync(
  Schema.Struct({ url: Schema.String })
);

export type SendBody = Partial<SendMessageRequest> & {
  readonly content: RichText;
};

const encodeDate = (date: Date) => date.toISOString();

const conversationPath = (conversationId: ConversationId) =>
  `/v1/chat/conversations/${conversationId}`;

const messagePath = (conversationId: ConversationId, messageId: ExternalId) =>
  `${conversationPath(conversationId)}/messages/${encodeURIComponent(messageId)}`;

export const sendMessage = async (
  conversationId: ConversationId,
  body: SendBody
) =>
  decodeMessage(
    await (
      await request(
        `${conversationPath(conversationId)}/messages`,
        jsonBody("POST", body)
      )
    ).json()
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
    { ...body, sendAt: encodeDate(body.sendAt) },
    decodeScheduled
  );

export const fetchScheduled = async (workspaceId: ChatWorkspaceId) =>
  decodeScheduledList(
    await (await request(`/v1/chat/workspaces/${workspaceId}/scheduled`)).json()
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
  decodeMessage(
    await (
      await request(
        messagePath(conversationId, messageId),
        jsonBody("PATCH", { content })
      )
    ).json()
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

export const fetchPermalink = async (
  conversationId: ConversationId,
  messageId: ExternalId
) =>
  decodeLink(
    await (
      await request(`${messagePath(conversationId, messageId)}/link`)
    ).json()
  ).url;

export const forwardMessage = async (
  conversationId: ConversationId,
  messageId: ExternalId,
  target: ConversationId,
  note: RichText | null
) =>
  decodeMessage(
    await (
      await request(
        `${messagePath(conversationId, messageId)}/forward`,
        jsonBody("POST", { conversationId: target, note })
      )
    ).json()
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

export interface UploadOptions {
  readonly onProgress?: (fraction: number) => void;
  readonly snippetType?: string;
  readonly title?: string;
}

const parseBody = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const postForm = (
  path: string,
  form: FormData,
  onProgress: (fraction: number) => void
) =>
  new Promise<unknown>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", path);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(event.loaded / event.total);
      }
    };
    xhr.onload = () => {
      const body = parseBody(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(body);
        return;
      }
      reject(
        new MailRequestError(
          path,
          xhr.status,
          body,
          xhr.getResponseHeader(TRACE_ID_HEADER)
        )
      );
    };
    xhr.onerror = () => reject(new MailRequestError(path, 0));
    xhr.send(form);
  });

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
    await postForm(
      `/v1/chat/workspaces/${workspaceId}/files`,
      form,
      options.onProgress ?? IGNORE_PROGRESS
    )
  );
};
