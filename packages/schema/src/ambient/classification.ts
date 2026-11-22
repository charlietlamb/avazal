import { Schema } from "effect";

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
