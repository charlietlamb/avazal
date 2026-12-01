import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import type {
  Attachment,
  ChatMessage,
} from "@avazal/schema/chat/messages/message";
import {
  EMPTY_RICH_TEXT,
  plainText,
} from "@avazal/schema/chat/messages/rich-text";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import {
  type Notice,
  type NoticePlace,
  noticePath,
} from "@avazal/schema/chat/notices/notice";
import type {
  NoticeKind,
  NoticeRoute,
  NoticeSettings,
} from "@avazal/schema/chat/notices/notice-settings";
import { messageKey } from "../domain/messages/message-key";
import {
  MESSAGE_NOTICE_KIND,
  type NoticeRules,
  noticeReason,
  noticeText,
  routeFor,
} from "../domain/notices/notice-rules";
import { todoNoticeText } from "../domain/notices/todo-rules";
import type { SentNotice } from "../ports/sent-notices";
import type { NoticeMessage } from "../repositories/notices/notice-messages";
import type { DueReminder } from "../repositories/notices/notice-reminders";
import type { NoticeTodo } from "../repositories/notices/notice-todos";

const GONE = "This message is no longer available.";

const threadRootOf = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id
    ? message.thread.rootId
    : null;

const attachmentText = (attachment: Attachment) => {
  switch (attachment._tag) {
    case "MessageShare":
      return attachment.preview?.text ?? "";
    case "Card":
      return attachment.title ?? plainText(attachment.text ?? EMPTY_RICH_TEXT);
    case "Unfurl":
      return attachment.title ?? attachment.url;
    case "WorkObject":
      return attachment.title;
    default:
      return "";
  }
};

const filesText = ([file, ...rest]: ChatMessage["files"]) => {
  if (file === undefined) {
    return "";
  }
  return rest.length === 0
    ? (file.title ?? file.name)
    : `${rest.length + 1} files`;
};

export const messagePreview = (message: ChatMessage, text: string) =>
  [text, ...message.attachments.map(attachmentText), filesText(message.files)]
    .map((part) => shortcodeText(part).trim())
    .find((part) => part !== "") ?? "";

const reminderBody = (message: ChatMessage | null) =>
  message === null || message.deletedAt !== null
    ? GONE
    : messagePreview(message, plainText(message.content));

const located = (
  workspaceId: string,
  place: NoticePlace,
  messageId: string
) => ({
  place,
  path: noticePath({ workspaceId, messageId, ...place }),
});

export const messageNotice = (
  workspaceId: string,
  found: NoticeMessage,
  rules: NoticeRules & {
    readonly notices: NoticeSettings;
    readonly showPreview: boolean;
    readonly slackOpen: boolean;
  }
): Notice | null => {
  const reason = noticeReason(found.facts, rules);
  const route =
    reason === null
      ? null
      : routeFor(
          MESSAGE_NOTICE_KIND[reason],
          { ...rules.prefs, notices: rules.notices },
          rules.slackOpen
        );
  if (reason === null || route === null) {
    return null;
  }
  const { message } = found;
  return {
    id: messageKey(message.conversationId, message.id),
    reason,
    ...route,
    at: message.sentAt,
    ...noticeText({
      activity: found.activity,
      author: found.author,
      comment: found.facts.comment === "reply",
      place: found.place,
      preview: messagePreview(message, found.preview),
      reason,
      showPreview: rules.showPreview,
    }),
    ...located(
      workspaceId,
      {
        conversationId: message.conversationId,
        threadRootId: threadRootOf(message),
      },
      message.id
    ),
  };
};

export const todoNotice = (
  workspaceId: string,
  todo: NoticeTodo,
  kind: NoticeKind,
  route: NoticeRoute,
  seq: number,
  at: Date
): Notice => {
  const { change } = todo;
  const place = { conversationId: todo.conversationId, threadRootId: null };
  const search = new URLSearchParams({
    panel: `list:${change.fileId}`,
    item: `${change.fileId}:${change.itemId}`,
  });
  return {
    id: `todo:${workspaceId}:${seq}`,
    reason: "todo",
    ...route,
    at,
    ...todoNoticeText({ ...todo, change: change.change, kind }),
    place,
    path: `${noticePath({ workspaceId, ...place })}&${search}`,
  };
};

export const reminderNotice = (
  workspaceId: string,
  due: DueReminder,
  route: NoticeRoute
): Notice => ({
  id: `${due.ref.conversationId}:${due.ref.messageId}:${due.remindAt.toISOString()}`,
  reason: "reminder",
  ...route,
  at: due.remindAt,
  title: `Reminder: ${due.author}`,
  body: reminderBody(due.message),
  ...located(
    workspaceId,
    { conversationId: due.ref.conversationId, threadRootId: null },
    due.ref.messageId
  ),
});

export const sentNotice = (
  notice: SentNotice,
  prefs: Pick<ChatPreferences, "desktopNotifications" | "notices">
): Notice[] => {
  const route = routeFor(notice.reason, prefs, false);
  return route === null ? [] : [{ ...notice, ...route }];
};
