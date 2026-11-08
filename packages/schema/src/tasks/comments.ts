import { Schema } from "effect";
import { Member } from "../chat/chat";
import { ChatMessage } from "../chat/messages/message";
import { RichText } from "../chat/messages/rich-text";

export const TaskComments = Schema.Struct({
  messages: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
  more: Schema.Boolean,
});
export type TaskComments = typeof TaskComments.Type;

export const TaskCommentCreate = Schema.Struct({ content: RichText });
export type TaskCommentCreate = typeof TaskCommentCreate.Type;

/* A comment thread read through the desktop app's Slack session, as Slack returned it. */
export const TaskCommentThread = Schema.Struct({
  messages: Schema.Array(Schema.Unknown),
  more: Schema.Boolean,
});
export type TaskCommentThread = typeof TaskCommentThread.Type;
