import { Schema } from "effect";
import {
  ChatAccountId,
  ChatWorkspaceId,
  ConversationId,
  SlackChannelId,
  SlackMemberId,
  SlackMessageId,
} from "../../chat/ids";
import { SlackRunEvent } from "./native-event";

export const SlackDestination = Schema.Struct({
  accountId: ChatAccountId,
  workspaceId: ChatWorkspaceId,
  memberId: SlackMemberId,
});
export type SlackDestination = typeof SlackDestination.Type;

export const SlackNativeSettings = Schema.Struct({
  destination: SlackDestination,
  recipe: Schema.Literal("forward", "summarize"),
  billingConnectionId: Schema.optional(Schema.NonEmptyString),
  requestedModel: Schema.optional(Schema.NonEmptyString),
});
export type SlackNativeSettings = typeof SlackNativeSettings.Type;

export const SlackNativeInput = Schema.Struct({
  ...SlackNativeSettings.fields,
  event: SlackRunEvent,
  ruleRevision: Schema.Int.pipe(Schema.positive()),
  templateVersion: Schema.Literal(1),
  readScope: Schema.Array(ConversationId),
  prompt: Schema.String,
});
export type SlackNativeInput = typeof SlackNativeInput.Type;

const SlackSource = Schema.Struct({
  conversationId: ConversationId,
  messageId: SlackMessageId,
});

export const SlackEvidence = Schema.Struct({
  source: SlackSource,
  text: Schema.String,
  occurredAt: Schema.Date,
});
export type SlackEvidence = typeof SlackEvidence.Type;

export const SlackResult = Schema.TaggedStruct("SlackResult", {
  text: Schema.NonEmptyString.pipe(Schema.maxLength(3000)),
  sources: Schema.NonEmptyArray(SlackSource),
  resolvedModel: Schema.optional(Schema.NonEmptyString),
});
export type SlackResult = typeof SlackResult.Type;

const NoAction = Schema.TaggedStruct("NoAction", {
  reason: Schema.Literal("irrelevant", "insufficient_evidence", "empty"),
});

export const SlackDecision = Schema.Union(NoAction, SlackResult);

export const SlackBlock = Schema.Literal(
  "feature_off",
  "rule_changed",
  "access_revoked",
  "destination_changed",
  "model_unavailable",
  "invalid_result"
);
export type SlackBlock = typeof SlackBlock.Type;

export const NativeExecution = Schema.Union(
  Schema.TaggedStruct("Queued", {}),
  NoAction,
  Schema.TaggedStruct("ReadyToSend", { resultRef: Schema.String }),
  Schema.TaggedStruct("ExecutionBlocked", { reason: SlackBlock })
);
export type NativeExecution = typeof NativeExecution.Type;

const SlackReceipt = Schema.Struct({
  key: Schema.NonEmptyString,
  channelId: SlackChannelId,
  messageId: SlackMessageId,
});

export const NativeDelivery = Schema.Union(
  Schema.TaggedStruct("Pending", {}),
  Schema.TaggedStruct("Sending", {}),
  Schema.TaggedStruct("Delivered", { receipt: SlackReceipt }),
  Schema.TaggedStruct("Skipped", {
    reason: Schema.Literal("dm_off", "preview", "no_action"),
  }),
  Schema.TaggedStruct("Blocked", { reason: SlackBlock }),
  Schema.TaggedStruct("RetryableFailure", {
    reason: Schema.Literal("throttled"),
    nextAttemptAt: Schema.Date,
  }),
  Schema.TaggedStruct("Uncertain", {
    reason: Schema.Literal("send_unconfirmed"),
  }),
  Schema.TaggedStruct("Failed", {
    reason: Schema.Literal("rejected", "retry_exhausted"),
  })
);
export type NativeDelivery = typeof NativeDelivery.Type;

export const NativeProgress = Schema.Struct({
  execution: NativeExecution,
  delivery: NativeDelivery,
  attempts: Schema.NonNegativeInt,
});
export type NativeProgress = typeof NativeProgress.Type;
