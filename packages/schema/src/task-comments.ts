import { Schema } from "effect";
import { Member } from "./chat";
import { ChatMessage } from "./chat-message";
import { RichText } from "./chat-rich-text";

export const TaskComments = Schema.Struct({
  messages: Schema.Array(ChatMessage),
  members: Schema.Array(Member),
  more: Schema.Boolean,
});
export type TaskComments = typeof TaskComments.Type;

export const TaskCommentCreate = Schema.Struct({ content: RichText });
export type TaskCommentCreate = typeof TaskCommentCreate.Type;
