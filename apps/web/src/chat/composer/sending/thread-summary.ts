import type { MessagePage } from "@avazal/schema/chat/api/read";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import {
  type OutboxEntry,
  type OutboxStatus,
  threadEntries,
} from "@/chat/composer/outbox/outbox";

type Thread = ChatMessage["thread"];

const IN_FLIGHT: ReadonlySet<OutboxStatus["_tag"]> = new Set([
  "Sending",
  "Waiting",
  "Unconfirmed",
  "Unsynced",
]);

const counts = (thread: Thread, at: Date) =>
  thread !== null &&
  thread.latestReplyAt !== null &&
  thread.latestReplyAt.getTime() >= at.getTime();

const withOneMore = (
  thread: Thread,
  rootId: ExternalId,
  memberId: ExternalId | null,
  at: Date
): NonNullable<Thread> => {
  const members = thread?.replyMemberIds ?? [];
  return {
    rootId,
    broadcast: thread?.broadcast ?? false,
    locked: thread?.locked ?? false,
    following: thread?.following ?? true,
    rootPreview: thread?.rootPreview ?? null,
    replyCount: (thread?.replyCount ?? 0) + 1,
    replyMemberIds:
      memberId === null || members.includes(memberId)
        ? members
        : [...members, memberId],
    latestReplyAt: at,
  };
};

export const withPendingReplies = (
  message: ChatMessage,
  entries: readonly OutboxEntry[],
  me: ExternalId | null
): Thread =>
  threadEntries(entries, message.conversationId, message.id)
    .filter(
      (entry) =>
        IN_FLIGHT.has(entry.status._tag) &&
        !counts(message.thread, entry.createdAt)
    )
    .reduce<Thread>(
      (thread, entry) => withOneMore(thread, message.id, me, entry.createdAt),
      message.thread
    );

export const withLandedReply = (
  page: MessagePage,
  rootId: ExternalId,
  reply: ChatMessage
): MessagePage => {
  const root = page.messages.find((message) => message.id === rootId);
  if (root === undefined || counts(root.thread, reply.sentAt)) {
    return page;
  }
  const thread = withOneMore(
    root.thread,
    rootId,
    reply.author._tag === "Member" ? reply.author.memberId : null,
    reply.sentAt
  );
  return {
    ...page,
    messages: page.messages.map((message) =>
      message === root ? { ...message, thread } : message
    ),
  };
};
