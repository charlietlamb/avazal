import type { Member } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import { richTextMarkdown } from "@avazal/schema/chat/messages/rich-text-markdown";
import type { CanvasCommentThread } from "@avazal/schema/documents/canvas-comments";
import type { PublicComment } from "@avazal/schema/public/comments";
import { memberId } from "@avazal/schema/public/ids";
import type { TaskPerson } from "@avazal/schema/public/tasks";
import type { TaskComments } from "@avazal/schema/tasks/comments";
import { Array as Arr, Order } from "effect";

type Source = PublicComment["source"];

const authorOf = (
  message: ChatMessage,
  members: readonly Member[]
): TaskPerson | null => {
  const { author } = message;
  if (author._tag === "App") {
    return { id: author.appId, name: author.name };
  }
  if (author._tag === "Unknown") {
    return null;
  }
  const member = members.find(
    ({ externalId }) => externalId === author.memberId
  );
  return member === undefined
    ? { id: author.memberId, name: author.memberId }
    : {
        id: memberId(member.workspaceId, member.externalId),
        name: member.displayName ?? member.name,
      };
};

export const commentOf = (
  message: ChatMessage,
  members: readonly Member[],
  source: Source,
  thread: string | null = null
): PublicComment => {
  const names = new Map(
    members.map((member) => [member.externalId, member.name])
  );
  return {
    id: message.id,
    url: null,
    source,
    thread,
    anchor: null,
    replies: null,
    author: authorOf(message, members),
    markdown: richTextMarkdown(message.content, (id) => names.get(id)),
    sentAt: message.sentAt,
  };
};

const oldestFirst = Order.mapInput(
  Order.Date,
  (message: ChatMessage) => message.sentAt
);

export const commentsOf = (
  { messages, members }: TaskComments,
  source: Source,
  thread: string | null = null
) =>
  Arr.sort(messages, oldestFirst).map((message) =>
    commentOf(message, members, source, thread)
  );

export const threadOf = (thread: CanvasCommentThread): PublicComment => ({
  id: thread.id,
  url: null,
  source: "slack",
  thread: thread.id,
  anchor: thread.text,
  replies: thread.replyCount,
  author: null,
  markdown: null,
  sentAt: thread.latestReplyAt,
});
