import { HttpApiSchema } from "@effect/platform";
import { Option, Schema } from "effect";
import { ConnectRecovery } from "../connections/connect";
import { ChatWorkspaceId, ConversationId, ExternalId } from "../ids";
import { OperationId } from "../operations/operation-result";

export const ChatWriteOutcome = Schema.Literal("unknown", "delivered");
export type ChatWriteOutcome = typeof ChatWriteOutcome.Type;

export class ChatRejected extends Schema.TaggedError<ChatRejected>()(
  "ChatRejected",
  {
    reason: Schema.String,
    outcome: Schema.optional(ChatWriteOutcome),
    reconciliationId: Schema.optional(OperationId),
    reconnect: Schema.optional(Schema.Boolean),
    retryAfterSeconds: Schema.optional(
      Schema.NonNegative.pipe(Schema.finite())
    ),
    code: Schema.optional(Schema.String),
    recovery: Schema.optional(ConnectRecovery),
  },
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
  messageId: ExternalId,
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
