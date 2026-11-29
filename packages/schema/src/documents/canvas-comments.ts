import { Schema } from "effect";
import { ExternalId } from "../chat/ids";
import { ChatMessage } from "../chat/messages/message";
import { TaskCommentCreate } from "../tasks/comments";

export const CanvasCommentThread = Schema.Struct({
  id: ExternalId,
  text: Schema.String,
  replyCount: Schema.NonNegativeInt,
  memberIds: Schema.Array(ExternalId),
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
  threadId: ExternalId,
  message: ChatMessage,
});
export type CanvasCommentStarted = typeof CanvasCommentStarted.Type;
