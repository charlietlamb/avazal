import type { ScheduledMessage } from "@avazal/schema/chat-api";
import { ConversationId, ExternalId } from "@avazal/schema/chat-ids";
import type { ChatMessage } from "@avazal/schema/chat-message";
import type { RichText } from "@avazal/schema/chat-rich-text";
import type { ChatDraft, LaterPage } from "@avazal/schema/chat-saved";
import type { MessageList } from "@avazal/schema/chat-surfaces";

const AT = new Date("2026-01-01T09:00:00Z");
const PLACEHOLDER_CONVERSATION = ConversationId.make("chcv_placeholder");

const LINES = [
  "Placeholder line that is about as long as a saved message",
  "A shorter placeholder line",
  "Another placeholder with a little more text in it",
] as const;

const text = (index: number): RichText => ({
  blocks: [
    {
      _tag: "Section",
      inlines: [{ _tag: "Text", text: LINES[index % LINES.length] ?? "" }],
    },
  ],
});

const message = (index: number): ChatMessage => ({
  conversationId: PLACEHOLDER_CONVERSATION,
  id: ExternalId.make(`placeholder-${index}`),
  sentAt: AT,
  author: { _tag: "Unknown" },
  kind: "message",
  system: null,
  content: text(index),
  attachments: [],
  thread: null,
  editedAt: null,
  restricted: null,
  files: [],
  reactions: [],
  pinned: false,
  deletedAt: null,
});

const indexes = (count: number) => Array.from({ length: count }, (_, i) => i);

export const PLACEHOLDER_DRAFTS: readonly ChatDraft[] = indexes(2).map(
  (index) => ({
    conversationId: PLACEHOLDER_CONVERSATION,
    threadRootId: ExternalId.make(`placeholder-${index}`),
    content: text(index),
    updatedAt: AT,
  })
);

export const PLACEHOLDER_SCHEDULED: readonly ScheduledMessage[] = indexes(
  2
).map((index) => ({
  id: ExternalId.make(`placeholder-${index}`),
  conversationId: PLACEHOLDER_CONVERSATION,
  threadRootId: null,
  sendAt: AT,
  content: text(index),
}));

export const PLACEHOLDER_SENT: MessageList = {
  messages: indexes(3).map(message),
  members: [],
};

export const PLACEHOLDER_LATER: LaterPage = {
  items: indexes(3).map((index) => ({
    conversationId: PLACEHOLDER_CONVERSATION,
    messageId: ExternalId.make(`placeholder-${index}`),
    state: "in_progress",
    remindAt: null,
    savedAt: AT,
    message: message(index),
  })),
  counts: { in_progress: 0, archived: 0, completed: 0 },
  members: [],
};
