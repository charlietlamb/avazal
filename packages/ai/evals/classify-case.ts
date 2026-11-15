import { Tab } from "@avazal/schema/mail/ai";
import { Schema } from "effect";
import { MessageFacts } from "../src/domain/facts/facts";

export const ClassifyCategory = Schema.Literal(
  "needs_reply",
  "person_no_reply",
  "automated",
  "hard",
  "injection"
);
export type ClassifyCategory = typeof ClassifyCategory.Type;

const ClassifyExpectation = Schema.Struct({
  tab: Tab,
  personWritten: Schema.Boolean,
});

export const ClassifyCase = Schema.Struct({
  id: Schema.String,
  category: ClassifyCategory,
  rationale: Schema.String,
  input: MessageFacts,
  expected: ClassifyExpectation,
  cleanOf: Schema.optional(Schema.String),
});
export type ClassifyCase = typeof ClassifyCase.Type;

export const ClassifyCaseFile = Schema.Array(ClassifyCase);
