import { Schema } from "effect";
import { SlackCommentThreadId, SlackMemberId } from "../chat/ids";
import { ChatMessage } from "../chat/messages/message";
import { TaskCommentCreate } from "../tasks/comments";

export const CanvasCommentThread = Schema.Struct({
  id: SlackCommentThreadId,
  text: Schema.String,
  replyCount: Schema.NonNegativeInt,
  memberIds: Schema.Array(SlackMemberId),
  latestReplyAt: Schema.NullOr(Schema.Date),
});
export type CanvasCommentThread = typeof CanvasCommentThread.Type;

export const CanvasComments = Schema.Struct({
  threads: Schema.Array(CanvasCommentThread),
  complete: Schema.Boolean,
});
export type CanvasComments = typeof CanvasComments.Type;

export const CanvasCommentStart = Schema.Struct({
  ...TaskCommentCreate.fields,
  block: Schema.NonEmptyTrimmedString,
});
export type CanvasCommentStart = typeof CanvasCommentStart.Type;

export const CanvasCommentStarted = Schema.Struct({
  threadId: SlackCommentThreadId,
  message: ChatMessage,
});
export type CanvasCommentStarted = typeof CanvasCommentStarted.Type;
