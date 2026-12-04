import { HttpApiSchema } from "@effect/platform";
import { Option, Schema } from "effect";
import { describedId } from "../../ids/prefixed-id";
import { ConnectRecovery } from "../connections/connect";
import { ChatWorkspaceId, ConversationId, SlackMessageId } from "../ids";
import { OperationId } from "../operations/operation-result";

export const ChatWriteOutcome = Schema.Literal("unknown", "delivered");
export type ChatWriteOutcome = typeof ChatWriteOutcome.Type;

export const ChatRejectionFields = {
  reason: Schema.String,
  outcome: Schema.optional(ChatWriteOutcome),
  reconciliationId: Schema.optional(
    describedId(
      OperationId,
      "The write Avazal is still checking with Slack. Read the conversation again before retrying."
    )
  ),
  reconnect: Schema.optional(Schema.Boolean),
  retryAfterSeconds: Schema.optional(
    describedId(
      Schema.NonNegative.pipe(Schema.finite()),
      "Seconds to wait before retrying when Slack rate-limited the write."
    )
  ),
  code: Schema.optional(Schema.String),
  recovery: Schema.optional(ConnectRecovery),
};

export class ChatRejected extends Schema.TaggedError<ChatRejected>()(
  "ChatRejected",
  ChatRejectionFields,
  HttpApiSchema.annotations({ status: 422 })
) {}

const decodeRejected = Schema.decodeUnknownOption(ChatRejected);

export const busyRetryAfterSeconds = (body: unknown) =>
  Option.flatMap(decodeRejected(body), (rejected) =>
    Option.fromNullable(rejected.retryAfterSeconds)
  );

export const WorkspaceQuery = Schema.Struct({ workspaceId: ChatWorkspaceId });

export const WorkspacePath = Schema.Struct({ workspaceId: ChatWorkspaceId });

export const ConversationPath = Schema.Struct({
  conversationId: ConversationId,
});

export const MessagePath = Schema.Struct({
  conversationId: ConversationId,
  messageId: SlackMessageId,
});

export const ReactionPath = Schema.Struct({
  ...MessagePath.fields,
  emoji: Schema.String,
});

export const Seq = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.nonNegative()
);

const MESSAGE_PAGE_MAX = 200;

export const MessageLimit = Schema.NumberFromString.pipe(
  Schema.int(),
  Schema.between(1, MESSAGE_PAGE_MAX)
);
