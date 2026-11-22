import { Schema } from "effect";

export const FeedbackKind = Schema.Literal(
  "corrected",
  "undone",
  "unlinked",
  "notified"
);
export type FeedbackKind = typeof FeedbackKind.Type;
