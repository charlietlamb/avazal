import { shortcodeText } from "@avazal/schema/chat/messages/emoji-text";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { plainText } from "@avazal/schema/chat/messages/rich-text";
import type { ChatPreferences } from "@avazal/schema/chat/messages/saved";
import {
  type Notice,
  type NoticePlace,
  noticePath,
} from "@avazal/schema/chat/notices/notice";
import { messageKey } from "../domain/messages/message-key";
import {
  type NoticeRules,
  noticeReason,
  noticeText,
} from "../domain/notices/notice-rules";
import type { NoticeMessage } from "../repositories/notices/notice-messages";
import type { DueReminder } from "../repositories/notices/notice-reminders";

const GONE = "This message is no longer available.";

const threadRootOf = (message: ChatMessage) =>
  message.thread !== null && message.thread.rootId !== message.id
    ? message.thread.rootId
    : null;

const previewOf = (text: string) => shortcodeText(text).trim();

const reminderBody = (message: ChatMessage | null) => {
  if (message === null || message.deletedAt !== null) {
    return GONE;
  }
  const text = previewOf(plainText(message.content));
  const [file] = message.files;
  return text !== "" || file === undefined ? text : (file.title ?? file.name);
};

const located = (workspaceId: string, place: NoticePlace) => ({
  place,
  path: noticePath({ workspaceId, ...place }),
});

export const messageNotice = (
  workspaceId: string,
  found: NoticeMessage,
  rules: NoticeRules & { readonly showPreview: boolean }
): Notice | null => {
  const reason = noticeReason(found.facts, rules);
  if (reason === null) {
    return null;
  }
  const { message } = found;
  return {
    id: messageKey(message.conversationId, message.id),
    reason,
    delivery: "native",
    at: message.sentAt,
    ...noticeText({
      activity: found.activity,
      author: found.author,
      place: found.place,
      preview: previewOf(found.preview),
      reason,
      showPreview: rules.showPreview,
    }),
    ...located(workspaceId, {
      conversationId: message.conversationId,
      threadRootId: threadRootOf(message),
    }),
  };
};

export const reminderNotice = (
  workspaceId: string,
  due: DueReminder,
  prefs: Pick<ChatPreferences, "desktopNotifications">
): Notice => ({
  id: `${due.ref.conversationId}:${due.ref.messageId}:${due.remindAt.toISOString()}`,
  reason: "reminder",
  delivery: prefs.desktopNotifications ? "native" : "inApp",
  at: due.remindAt,
  title: `Reminder: ${due.author}`,
  body: reminderBody(due.message),
  ...located(workspaceId, {
    conversationId: due.ref.conversationId,
    threadRootId: null,
  }),
});
