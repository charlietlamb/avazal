import type { Thread } from "@avazal/schema/mail";
import type { DateTime } from "effect";
import { messageTime } from "@/mail/mail-time";
import { latestMessage } from "@/mail/thread";

export const updateSenderLine = (thread: Thread, now: DateTime.Utc) => {
  const message = latestMessage(thread);
  if (!message) {
    return "";
  }
  return [
    message.from.name,
    message.from.email,
    messageTime(message.sentAt, now),
  ].join(" · ");
};

export const skipInboxLabel = (suggestion: string) =>
  `Skip inbox for ${suggestion}`;
