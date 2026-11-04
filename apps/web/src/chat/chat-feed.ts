import {
  type ChatFeedEvent,
  Presence,
  type StoredChatEvent,
} from "@avazal/schema/chat";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { QueryKey } from "@tanstack/react-query";
import { Match, Schema } from "effect";
import { chatKeys } from "@/chat/chat-keys";

const ChangedHint = Schema.Struct({
  workspaceId: Schema.String,
  seq: Schema.Number,
});

const PresenceEvent = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  presences: Schema.Array(Presence),
});

const TypingEvent = Schema.Struct({
  workspaceId: ChatWorkspaceId,
  conversationId: ConversationId,
  threadRootId: Schema.NullOr(ExternalId),
  memberId: ExternalId,
});
export type TypingSignal = typeof TypingEvent.Type;

const CanvasEvent = Schema.Struct({
  fileId: Schema.String,
  memberId: Schema.NullOr(Schema.String),
});

const parseEvent = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.decodeUnknownOption(Schema.parseJson(schema));

export const parseHint = parseEvent(ChangedHint);
export const parsePresenceEvent = parseEvent(PresenceEvent);
export const parseTypingEvent = parseEvent(TypingEvent);
export const parseCanvasEvent = parseEvent(CanvasEvent);

const keysFor = (workspaceId: ChatWorkspaceId) => {
  const sidebar = chatKeys.sidebar(workspaceId);
  const activity = chatKeys.activity(workspaceId);
  const workspace = chatKeys.workspace(workspaceId);
  const messages = (conversationId: ConversationId) => [
    chatKeys.messages(workspaceId, conversationId),
  ];
  const messageChanged = ({
    conversationId,
  }: {
    readonly conversationId: ConversationId;
  }) => [...messages(conversationId), sidebar, activity];
  return Match.typeTags<ChatFeedEvent, readonly QueryKey[]>()({
    "message.upserted": messageChanged,
    "message.deleted": messageChanged,
    "reactions.changed": ({ conversationId }) => [
      ...messages(conversationId),
      activity,
    ],
    "thread.changed": ({ conversationId, rootId }) => [
      chatKeys.replies(workspaceId, conversationId, rootId),
      ...messages(conversationId),
      chatKeys.threads(workspaceId),
      activity,
    ],
    "conversation.changed": ({ conversationId }) => [
      ...messages(conversationId),
      sidebar,
    ],
    "conversation.removed": () => [sidebar],
    "membership.changed": () => [sidebar],
    "read.changed": ({ conversationId }) => [
      sidebar,
      ...messages(conversationId),
    ],
    "member.changed": () => [workspace],
    "org.changed": () => [workspace],
    "emoji.changed": () => [workspace],
    "file.changed": () => [workspace],
    "presence.changed": () => [],
    "sidebar.changed": () => [sidebar],
    "workspace.changed": () => [chatKeys.workspaces, workspace],
  });
};

export const staleKeys = (
  workspaceId: ChatWorkspaceId,
  events: readonly StoredChatEvent[]
): readonly QueryKey[] => {
  const forEvent = keysFor(workspaceId);
  const unique = new Map<string, QueryKey>();
  for (const stored of events) {
    for (const key of forEvent(stored.event)) {
      unique.set(JSON.stringify(key), key);
    }
  }
  return [...unique.values()];
};
