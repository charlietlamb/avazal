import type { ScheduledMessage } from "@avazal/schema/chat/api/write";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import type { ChatMessage } from "@avazal/schema/chat/messages/message";
import type { ChatDraft } from "@avazal/schema/chat/messages/saved";
import { markdownWith } from "@avazal/schema/public/body";
import type { PublicConversation } from "@avazal/schema/public/conversations";
import { draftId, messageId, scheduledId } from "@avazal/schema/public/ids";
import type { PublicMessage } from "@avazal/schema/public/messages";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";

const DM_TITLE = "Direct message";

const nameOf = (member: Member) => member.displayName ?? member.name;

export const memberNames = (members: readonly Member[]) =>
  new Map(members.map((member) => [member.externalId, nameOf(member)]));

export const conversationTitle = (
  conversation: Conversation,
  names: ReadonlyMap<string, string> = new Map()
) =>
  conversation.name ??
  (conversation.dmMemberId === null
    ? undefined
    : names.get(conversation.dmMemberId)) ??
  DM_TITLE;

interface ConversationExtras {
  readonly joined?: boolean;
  readonly memberCount?: number;
  readonly mentions?: number;
  readonly names?: ReadonlyMap<string, string>;
  readonly unread?: number;
}

export const chatConversation = (
  conversation: Conversation,
  extras: ConversationExtras = {}
): PublicConversation => ({
  id: conversation.id,
  url: objectUrl(conversation.id),
  source: "slack",
  title: conversationTitle(conversation, extras.names),
  kind: conversation.kind,
  unread: extras.unread,
  mentions: extras.mentions,
  archived: conversation.archived,
  lastMessageAt: conversation.latestMessageAt,
  provider: {
    source: "slack",
    conversation,
    memberCount: extras.memberCount,
    joined: extras.joined,
  },
});

const authorName = (
  author: ChatMessage["author"],
  names: ReadonlyMap<string, string>
) => {
  if (author._tag === "Member") {
    return names.get(author.memberId) ?? null;
  }
  return author._tag === "App" ? author.name : null;
};

const threadOf = (conversationId: string, rootId: string | null | undefined) =>
  rootId == null ? null : messageId(conversationId, rootId);

export const chatMessages = (members: readonly Member[]) => {
  const names = memberNames(members);
  const markdown = markdownWith(members);
  return (message: ChatMessage): PublicMessage => {
    const rootId = message.thread?.rootId;
    const author = message.author;
    return {
      id: messageId(message.conversationId, message.id),
      url: objectUrl(message.conversationId, message.id),
      source: "slack",
      conversation: message.conversationId,
      thread:
        rootId === message.id ? null : threadOf(message.conversationId, rootId),
      state: "sent",
      from: authorName(author, names),
      at: message.sentAt,
      markdown: markdown(message.content),
      provider: { source: "slack", message },
    };
  };
};

const unsent = markdownWith([]);

export const chatDraft = (draft: ChatDraft): PublicMessage => ({
  id: draftId(draft.conversationId, draft.threadRootId),
  url: objectUrl(draft.conversationId),
  source: "slack",
  conversation: draft.conversationId,
  thread: threadOf(draft.conversationId, draft.threadRootId),
  state: "draft",
  from: null,
  at: draft.updatedAt,
  markdown: unsent(draft.content),
});

export const chatScheduled = (scheduled: ScheduledMessage): PublicMessage => ({
  id: scheduledId(scheduled.conversationId, scheduled.id),
  url: objectUrl(scheduled.conversationId),
  source: "slack",
  conversation: scheduled.conversationId,
  thread: threadOf(scheduled.conversationId, scheduled.threadRootId),
  state: "scheduled",
  from: null,
  at: scheduled.sendAt,
  markdown: unsent(scheduled.content),
});
