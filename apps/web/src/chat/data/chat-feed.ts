import type { ChatFeedEvent, StoredChatEvent } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import {
  ChatAgentStatusFrame,
  ChatAmbientFrame,
  ChatCanvasFrame,
  ChatChangedFrame,
  ChatPresenceFrame,
  ChatTypingFrame,
} from "@avazal/schema/chat/live-events";
import type { QueryKey } from "@tanstack/react-query";
import { Match, Schema } from "effect";
import { chatKeys } from "@/chat/data/chat-keys";

export type TypingSignal = ChatTypingFrame;
export type AgentStatusSignal = ChatAgentStatusFrame;

const parseEvent = <A, I>(schema: Schema.Schema<A, I>) =>
  Schema.decodeUnknownOption(Schema.parseJson(schema));

export const parseHint = parseEvent(ChatChangedFrame);
export const parsePresenceEvent = parseEvent(ChatPresenceFrame);
export const parseTypingEvent = parseEvent(ChatTypingFrame);
export const parseAgentStatusEvent = parseEvent(ChatAgentStatusFrame);
export const parseCanvasEvent = parseEvent(ChatCanvasFrame);
export const parseAmbientEvent = parseEvent(ChatAmbientFrame);

export const deliveredKey = (
  conversationId: ConversationId,
  messageId: ExternalId
) => `${conversationId}:${messageId}`;

const keysFor = (
  workspaceId: ChatWorkspaceId,
  delivered: ReadonlySet<string>
) => {
  const sidebar = chatKeys.sidebar(workspaceId);
  const activity = chatKeys.activity(workspaceId);
  const workspace = chatKeys.workspace(workspaceId);
  const sent = chatKeys.sent(workspaceId);
  const canvases = chatKeys.canvases(workspaceId);
  const { assistant } = chatKeys;
  const messages = (conversationId: ConversationId) => [
    chatKeys.messages(workspaceId, conversationId),
  ];
  const messageChanged = ({
    conversationId,
  }: {
    readonly conversationId: ConversationId;
  }) => [...messages(conversationId), sidebar, activity, assistant, sent];
  const fileChanged = () => [
    chatKeys.conversationFiles(workspaceId),
    canvases,
    chatKeys.canvas(workspaceId),
    chatKeys.canvasDocument(workspaceId),
    chatKeys.tabTitles(workspaceId),
  ];
  return Match.typeTags<ChatFeedEvent, readonly QueryKey[]>()({
    "message.upserted": (event) =>
      delivered.has(deliveredKey(event.conversationId, event.messageId))
        ? [sidebar, activity, assistant, sent]
        : messageChanged(event),
    "message.deleted": messageChanged,
    "reactions.changed": ({ conversationId }) => [
      ...messages(conversationId),
      activity,
      assistant,
    ],
    "thread.changed": ({ conversationId, rootId }) => [
      chatKeys.replies(workspaceId, conversationId, rootId),
      ...messages(conversationId),
      chatKeys.threads(workspaceId),
      sidebar,
      activity,
      assistant,
    ],
    "conversation.changed": ({ conversationId }) => [
      ...messages(conversationId),
      chatKeys.conversation(workspaceId, conversationId),
      chatKeys.conversationMembers(workspaceId, conversationId),
      sidebar,
      canvases,
    ],
    "conversation.removed": () => [sidebar, canvases, sent],
    "membership.changed": ({ conversationId }) => [
      chatKeys.conversationMembers(workspaceId, conversationId),
      sidebar,
      canvases,
      sent,
    ],
    "read.changed": ({ conversationId }) => [
      chatKeys.threads(workspaceId),
      sidebar,
      ...messages(conversationId),
    ],
    "member.changed": ({ memberId }) => [
      chatKeys.profile(workspaceId, memberId),
    ],
    "org.changed": () => [workspace],
    "emoji.changed": () => [chatKeys.emoji(workspaceId)],
    "file.changed": fileChanged,
    "task.changed": fileChanged,
    "presence.changed": () => [],
    "sidebar.changed": () => [
      sidebar,
      chatKeys.threads(workspaceId),
      chatKeys.messages(workspaceId),
      chatKeys.replies(workspaceId),
    ],
    "workspace.changed": () => [chatKeys.workspaces, workspace],
  });
};

export const staleKeys = (
  workspaceId: ChatWorkspaceId,
  events: readonly StoredChatEvent[],
  delivered: ReadonlySet<string> = new Set()
): readonly QueryKey[] => {
  const forEvent = keysFor(workspaceId, delivered);
  const unique = new Map<string, QueryKey>();
  for (const stored of events) {
    for (const key of forEvent(stored.event)) {
      unique.set(JSON.stringify(key), key);
    }
  }
  return [...unique.values()];
};
