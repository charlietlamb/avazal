import { SenderOverride, StoredTab } from "@avazal/schema/mail-ai";
import { Schema } from "effect";
import { MessageFacts } from "../src/domain/facts";

export const ClassifyCategory = Schema.Literal(
  "needs_reply",
  "person_no_reply",
  "automated",
  "hard",
  "label",
  "injection"
);
export type ClassifyCategory = typeof ClassifyCategory.Type;

export const EvalLabel = Schema.Struct({
  name: Schema.String,
  description: Schema.String,
});
export type EvalLabel = typeof EvalLabel.Type;

export const ClassifyExpectation = Schema.Struct({
  tab: StoredTab,
  personWritten: Schema.Boolean,
  labels: Schema.optional(Schema.Array(Schema.String)),
});
export type ClassifyExpectation = typeof ClassifyExpectation.Type;

export const ClassifyCase = Schema.Struct({
  id: Schema.String,
  category: ClassifyCategory,
  rationale: Schema.String,
  input: MessageFacts,
  override: Schema.optional(SenderOverride),
  expected: ClassifyExpectation,
  cleanOf: Schema.optional(Schema.String),
});
export type ClassifyCase = typeof ClassifyCase.Type;

export const ClassifyCaseFile = Schema.Array(ClassifyCase);
