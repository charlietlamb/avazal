import { Schema } from "effect";
import { Member } from "../chat/chat";
import { ChatMessage } from "../chat/messages/message";
import { RichText } from "../chat/messages/rich-text";

export const TaskCommentContinuation = Schema.Struct({
  direction: Schema.Literal("newer"),
  availableAt: Schema.DateFromString,
});
export type TaskCommentContinuation = typeof TaskCommentContinuation.Type;

const CommentPage = {
  continuation: Schema.optional(TaskCommentContinuation),
  nextCursor: Schema.NullOr(Schema.String),
  hasMore: Schema.Boolean,
};

const WirePage = {
  continuation: CommentPage.continuation,
  nextCursor: Schema.optional(CommentPage.nextCursor),
  hasMore: Schema.optional(CommentPage.hasMore),
  more: Schema.optional(Schema.Boolean),
};

const decodePage = <
  A extends {
    readonly nextCursor?: string | null | undefined;
    readonly hasMore?: boolean | undefined;
    readonly more?: boolean | undefined;
  },
>(
  page: A
) => ({
  ...page,
  nextCursor: page.nextCursor ?? null,
  hasMore: page.hasMore ?? page.more ?? page.nextCursor != null,
});

const encodePage = <A extends { readonly hasMore: boolean }>(page: A) => ({
  ...page,
  more: page.hasMore,
});

export const TaskCommentsQuery = Schema.Struct({
  cursor: Schema.optional(Schema.String),
});

const TaskCommentMessage = Schema.extend(
  ChatMessage,
  Schema.Struct({ clientMessageId: Schema.optional(Schema.String) })
);

const CommentsFields = {
  messages: Schema.Array(TaskCommentMessage),
  members: Schema.Array(Member),
};
export const TaskComments = Schema.transform(
  Schema.Struct({ ...CommentsFields, ...WirePage }),
  Schema.typeSchema(Schema.Struct({ ...CommentsFields, ...CommentPage })),
  { decode: decodePage, encode: encodePage }
);
export type TaskComments = typeof TaskComments.Type;

const TaskCommentAttempt = Schema.Struct({
  clientMessageId: Schema.UUID,
  firstAttemptAt: Schema.Date,
  retry: Schema.Boolean,
});
export type TaskCommentAttempt = typeof TaskCommentAttempt.Type;

export const TaskCommentCreate = Schema.Struct({
  content: RichText,
  clientMessageId: Schema.optional(TaskCommentAttempt.fields.clientMessageId),
  firstAttemptAt: Schema.optional(TaskCommentAttempt.fields.firstAttemptAt),
  retry: Schema.optional(TaskCommentAttempt.fields.retry),
});
export type TaskCommentCreate = typeof TaskCommentCreate.Type;

/* A comment thread read through the desktop app's Slack session, as Slack returned it. */
const ThreadFields = {
  messages: Schema.Array(Schema.Unknown),
  cursor: Schema.optional(Schema.String),
};
export const TaskCommentThread = Schema.transform(
  Schema.Struct({ ...ThreadFields, ...WirePage }),
  Schema.typeSchema(Schema.Struct({ ...ThreadFields, ...CommentPage })),
  { decode: decodePage, encode: encodePage }
);
export type TaskCommentThread = typeof TaskCommentThread.Type;
