import type { Conversation } from "@avazal/schema/chat";
import type { ActivityPage, ThreadPage } from "@avazal/schema/chat-api";
import {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";

const PLACEHOLDER_LINES = [
  "Placeholder message that is about this long in the stream",
  "A shorter placeholder line",
  "Another placeholder message with a little more text to wrap a bit further across",
  "Short one",
] as const;

const MINUTE_MS = 60_000;
const ACTIVITY_PLACEHOLDERS = 6;

const placeholder = (
  conversation: Conversation,
  now: Date,
  index: number,
  count: number
): ChatMessage => ({
  conversationId: conversation.id,
  id: ExternalId.make(`placeholder-${index}`),
  sentAt: new Date(now.getTime() - (count - index) * MINUTE_MS),
  author: { _tag: "Unknown" },
  kind: "message",
  system: null,
  content: {
    blocks: [
      {
        _tag: "Section",
        inlines: [
          {
            _tag: "Text",
            text: PLACEHOLDER_LINES[index % PLACEHOLDER_LINES.length] ?? "",
          },
        ],
      },
    ],
  },
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

export const placeholderMessages = (
  conversation: Conversation,
  now: Date,
  count: number = PLACEHOLDER_LINES.length
): readonly ChatMessage[] =>
  Array.from({ length: count }, (_, index) =>
    placeholder(conversation, now, index, count)
  );

export const placeholderThread = (
  conversation: Conversation,
  now: Date,
  rootId: ExternalId
): ThreadPage => ({
  root: { ...placeholder(conversation, now, 0, 3), id: rootId },
  replies: [1, 2].map((index) => placeholder(conversation, now, index, 3)),
  members: [],
});

export const placeholderActivity = (now: Date): ActivityPage => {
  const conversation: Conversation = {
    id: ConversationId.make("chcv_placeholder"),
    workspaceId: ChatWorkspaceId.make("chws_placeholder"),
    externalId: ExternalId.make("placeholder"),
    kind: "channel",
    name: "channel",
    topic: null,
    purpose: null,
    dmMemberId: null,
    shared: "none",
    archived: false,
    readOnly: false,
    postingRestricted: false,
    threadsRestricted: false,
    tabs: [],
    huddle: null,
    latestMessageAt: null,
  };
  return {
    items: placeholderMessages(conversation, now, ACTIVITY_PLACEHOLDERS).map(
      (message) => ({
        kind: "mention",
        at: message.sentAt,
        message,
        actorId: null,
        emoji: null,
      })
    ),
    conversations: [],
    members: [],
  };
};
