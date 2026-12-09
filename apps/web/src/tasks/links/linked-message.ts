import type { Conversation } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { TaskRef } from "@avazal/schema/tasks/tasks";
import { parseSlackLink } from "@avazal/search/text/slack";

export const linkedMessage = (
  ref: TaskRef,
  conversations: ReadonlyMap<string, Conversation>
) => {
  const link = parseSlackLink(ref.url);
  return {
    conversation:
      link?.channel == null ? undefined : conversations.get(link.channel),
    messageId: link?.message == null ? null : ExternalId.make(link.message),
    threadId:
      link?.thread == null || link.thread === link.message
        ? null
        : ExternalId.make(link.thread),
  };
};
