import type { MessageThread } from "@avazal/schema/chat/messages/message";
import type { SlackMessage } from "../../schemas/messages/message";
import { toId, toIds } from "../ids";
import { optionalTsDate } from "../ts";

export const isReply = (message: SlackMessage): boolean =>
  message.thread_ts !== undefined &&
  message.thread_ts !== "" &&
  message.thread_ts !== message.ts;

export const messageThread = (message: SlackMessage): MessageThread | null => {
  const rootId = toId(message.thread_ts);
  if (rootId === null) {
    return null;
  }
  return isReply(message)
    ? {
        rootId,
        replyCount: 0,
        replyMemberIds: [],
        latestReplyAt: null,
        broadcast: message.subtype === "thread_broadcast",
        locked: false,
      }
    : {
        rootId,
        replyCount: Math.max(0, Math.trunc(message.reply_count ?? 0)),
        replyMemberIds: toIds(message.reply_users ?? []),
        latestReplyAt: optionalTsDate(message.latest_reply),
        broadcast: false,
        locked: message.is_locked ?? false,
      };
};
