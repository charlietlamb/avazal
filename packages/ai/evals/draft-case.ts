import { Schema } from "effect";
import { Address } from "../src/domain/facts/facts";

const DraftThreadMessage = Schema.Struct({
  from: Address,
  to: Schema.Array(Address),
  cc: Schema.Array(Address),
  sentAt: Schema.DateFromString,
  body: Schema.String,
});

const VoiceExample = Schema.Struct({
  to: Address,
  body: Schema.String,
});

const DraftExpectation = Schema.Struct({
  mustAnswer: Schema.Array(Schema.String),
  requiredGaps: Schema.Array(Schema.String),
  forbidden: Schema.Array(Schema.String),
});

export const DraftCase = Schema.Struct({
  id: Schema.String,
  sourceCase: Schema.String,
  rationale: Schema.String,
  owner: Address,
  subject: Schema.String,
  today: Schema.DateFromString,
  thread: Schema.NonEmptyArray(DraftThreadMessage),
  examples: Schema.Array(VoiceExample).pipe(Schema.maxItems(5)),
  instructions: Schema.String,
  expected: DraftExpectation,
});
export type DraftCase = typeof DraftCase.Type;

export const DraftCaseFile = Schema.Array(DraftCase);
