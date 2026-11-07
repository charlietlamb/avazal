import { Schema } from "effect";
import { TaskCommentThread } from "../tasks/comments";

export const SlackListCommentsRequest = Schema.Struct({
  workspaceId: Schema.String,
  fileId: Schema.String,
  itemId: Schema.String,
});
export type SlackListCommentsRequest = typeof SlackListCommentsRequest.Type;

export const SlackListCommentsOutcome = Schema.Union(
  Schema.TaggedStruct("Read", TaskCommentThread.fields),
  Schema.TaggedStruct("NotRead", { reason: Schema.String })
);
export type SlackListCommentsOutcome = typeof SlackListCommentsOutcome.Type;
