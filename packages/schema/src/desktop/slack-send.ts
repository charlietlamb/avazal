import { Schema } from "effect";
import { RichText } from "../chat/messages/rich-text";

export const SlackSendRequest = Schema.Struct({
  workspaceId: Schema.String,
  conversationId: Schema.String,
  content: RichText,
  threadRootId: Schema.NullOr(Schema.String),
  broadcast: Schema.Boolean,
  clientMessageId: Schema.String,
});
export type SlackSendRequest = typeof SlackSendRequest.Type;

export const SlackSent = Schema.TaggedStruct("Sent", {
  messageId: Schema.String,
  message: Schema.Unknown,
});

export const SlackNotSent = Schema.TaggedStruct("NotSent", {
  reason: Schema.String,
});

export const SlackSendUnknown = Schema.TaggedStruct("Unknown", {
  reason: Schema.String,
});

export const SlackSendOutcome = Schema.Union(
  SlackSent,
  SlackNotSent,
  SlackSendUnknown
);
export type SlackSendOutcome = typeof SlackSendOutcome.Type;
