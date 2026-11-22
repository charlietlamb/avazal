import { Schema } from "effect";
import { Probability } from "../ai/probability";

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
  id: Schema.String,
});
export type MessageRef = typeof MessageRef.Type;

export const chatMessageRef = (
  conversationId: string,
  messageId: string
): MessageRef => ({ source: "chat", id: `${conversationId}:${messageId}` });

export const LabelSource = Schema.Literal("rule", "jev", "fallback");
export type LabelSource = typeof LabelSource.Type;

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
