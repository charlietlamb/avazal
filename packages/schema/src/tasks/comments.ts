import { Schema } from "effect";
import { Member } from "../chat/chat";
import { ChatMessage } from "../chat/messages/message";
import { RichText } from "../chat/messages/rich-text";

const CommentPage = {
  nextCursor: Schema.NullOr(Schema.String),
  hasMore: Schema.Boolean,
};

export const TaskCommentsQuery = Schema.Struct({
  cursor: Schema.optional(Schema.String),
});

export const TaskComments = Schema.Struct({
  messages: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
  ...CommentPage,
});
export type TaskComments = typeof TaskComments.Type;

export const TaskCommentCreate = Schema.Struct({ content: RichText });
export type TaskCommentCreate = typeof TaskCommentCreate.Type;

/* A comment thread read through the desktop app's Slack session, as Slack returned it. */
export const TaskCommentThread = Schema.Struct({
  messages: Schema.Array(Schema.Unknown),
  cursor: Schema.optional(Schema.String),
  ...CommentPage,
});
export type TaskCommentThread = typeof TaskCommentThread.Type;
