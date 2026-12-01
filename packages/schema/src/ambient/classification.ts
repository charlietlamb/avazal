import { Schema } from "effect";
import { Probability } from "../ai/probability";
import { ItemVerdict } from "./triggers/item-list";

export const Priority = Schema.Literal(
  "urgent",
  "attention",
  "normal",
  "quiet"
);
export type Priority = typeof Priority.Type;

export const MessageType = Schema.Literal(
  "bug",
  "question",
  "request",
  "feature_request",
  "other"
);
export type MessageType = typeof MessageType.Type;

export const MessageSource = Schema.Literal("chat", "mail");
export type MessageSource = typeof MessageSource.Type;

export const MessageRef = Schema.Struct({
  source: MessageSource,
  conversationId: Schema.String.annotations({
    description:
      "The chcv_ conversation the message is in, from conversations_list.",
  }),
  id: Schema.String.annotations({
    description: "The message, a Slack message ts such as 1733050000.123456.",
  }),
});
export type MessageRef = typeof MessageRef.Type;

export const LabelSource = Schema.Literal("rule", "jev", "fallback");
export type LabelSource = typeof LabelSource.Type;

export const AMBIENT_POLICY_VERSION = 2;

export const Classification = Schema.Struct({
  message: MessageRef,
  type: MessageType,
  typeP: Probability,
  incidentP: Schema.optional(Probability),
  asksActionP: Schema.optional(Probability),
  source: LabelSource,
  model: Schema.optional(Schema.String),
  policyVersion: Schema.Int,
});
export type Classification = typeof Classification.Type;

export const LabelAnswers = Schema.Struct({
  messageType: Schema.partial(
    Schema.Record({ key: MessageType, value: Probability })
  ),
  about: Schema.Record({ key: Schema.String, value: Probability }),
  items: Schema.optional(Schema.Array(ItemVerdict)),
});
export type LabelAnswers = typeof LabelAnswers.Type;

export const FeedbackKind = Schema.Literal(
  "corrected",
  "undone",
  "unlinked",
  "notified",
  "not_a_match",
  "not_mine",
  "not_ask"
);
export type FeedbackKind = typeof FeedbackKind.Type;
