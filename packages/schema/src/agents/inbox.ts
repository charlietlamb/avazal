import { Schema } from "effect";
import {
  ChatWorkspaceWireId,
  ConversationId,
  describedExternalId,
  SlackMessageId,
} from "../chat/ids";

export const AgentPrompt = Schema.Struct({
  id: Schema.String.annotations({
    description: "The prompt, the cursor inbox_next resumes after.",
  }),
  workspaceId: ChatWorkspaceWireId.annotations({
    description: "The workspace the prompt arrived in.",
  }),
  conversationId: ConversationId,
  messageId: SlackMessageId,
  threadRootId: describedExternalId(
    "The thread to answer in: pass it to messages_send as threadRootId."
  ),
  author: Schema.String,
  place: Schema.String,
  text: Schema.String,
  at: Schema.Date,
});
export type AgentPrompt = typeof AgentPrompt.Type;

export const InboxRequest = Schema.Struct({
  cursor: Schema.optional(Schema.String).annotations({
    description:
      "The cursor from the last inbox.next. Passing it acknowledges every prompt before it.",
  }),
  waitSeconds: Schema.optional(
    Schema.Number.pipe(Schema.int(), Schema.between(0, 50))
  ).annotations({
    description: "How long to wait for a prompt when none is waiting.",
  }),
});

export const InboxPage = Schema.Struct({
  prompts: Schema.Array(AgentPrompt),
  cursor: Schema.String,
});
export type InboxPage = typeof InboxPage.Type;
