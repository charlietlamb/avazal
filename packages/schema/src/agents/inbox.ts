import { Schema } from "effect";
import { ConversationId, ExternalId } from "../chat/ids";

export const AgentPrompt = Schema.Struct({
  id: Schema.String,
  workspaceId: Schema.String,
  conversationId: ConversationId,
  messageId: ExternalId,
  threadRootId: ExternalId.annotations({
    description: "Reply here with messages.send to answer in the same thread.",
  }),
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
