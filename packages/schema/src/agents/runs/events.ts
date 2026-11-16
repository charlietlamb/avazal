import { Schema } from "effect";
import { Delivery } from "./harness";
import { AgentRunId } from "./ids";
import { RunImage } from "./image";

export const RunState = Schema.Literal(
  "queued",
  "working",
  "needs_input",
  "review",
  "done",
  "failed",
  "cancelled"
);
export type RunState = typeof RunState.Type;

export const FINAL_STATES = [
  "done",
  "failed",
  "cancelled",
] as const satisfies readonly RunState[];

const FINAL: ReadonlySet<RunState> = new Set(FINAL_STATES);

export const isFinal = (state: RunState) => FINAL.has(state);

export const StepKind = Schema.Literal(
  "read",
  "search",
  "run",
  "edit",
  "web",
  "tool"
);
export type StepKind = typeof StepKind.Type;

export const StepOutcome = Schema.Literal("ok", "failed");
export type StepOutcome = typeof StepOutcome.Type;

export const MessageVia = Schema.Literal("avazal", "slack", "vendor");
export type MessageVia = typeof MessageVia.Type;

export const QuestionOption = Schema.Struct({
  label: Schema.String,
  recommended: Schema.Boolean,
});
export type QuestionOption = typeof QuestionOption.Type;

export const TextDelta = Schema.TaggedStruct("TextDelta", {
  partId: Schema.String,
  delta: Schema.String,
});

export const TextDone = Schema.TaggedStruct("TextDone", {
  partId: Schema.String,
  text: Schema.String,
});

export const StepStarted = Schema.TaggedStruct("StepStarted", {
  stepId: Schema.String,
  kind: StepKind,
  title: Schema.String,
  detail: Schema.optional(Schema.String),
});

export const StepOutput = Schema.TaggedStruct("StepOutput", {
  stepId: Schema.String,
  chunk: Schema.String,
});

export const StepFinished = Schema.TaggedStruct("StepFinished", {
  stepId: Schema.String,
  outcome: StepOutcome,
  summary: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
});

export const Asked = Schema.TaggedStruct("Asked", {
  questionId: Schema.String,
  text: Schema.String,
  options: Schema.Array(QuestionOption),
});

export const Answered = Schema.TaggedStruct("Answered", {
  questionId: Schema.String,
  answer: Schema.String,
  by: Schema.String,
});

export const UserMessage = Schema.TaggedStruct("UserMessage", {
  messageId: Schema.String,
  text: Schema.String,
  by: Schema.String,
  via: MessageVia,
  delivery: Schema.optional(Delivery),
  images: Schema.optional(Schema.Array(RunImage)),
});

export const StateChanged = Schema.TaggedStruct("StateChanged", {
  state: RunState,
  detail: Schema.optional(Schema.String),
});

export const PullRequestState = Schema.Literal("open", "merged", "closed");
export type PullRequestState = typeof PullRequestState.Type;

export const PullRequestOpened = Schema.TaggedStruct("PullRequest", {
  url: Schema.String,
  title: Schema.optional(Schema.String),
  number: Schema.optional(Schema.Int),
  state: Schema.optional(PullRequestState),
});

export const Usage = Schema.TaggedStruct("Usage", {
  model: Schema.NullOr(Schema.String),
  costUsd: Schema.NullOr(Schema.Number),
});

export const RunEvent = Schema.Union(
  TextDelta,
  TextDone,
  StepStarted,
  StepOutput,
  StepFinished,
  Asked,
  Answered,
  UserMessage,
  StateChanged,
  PullRequestOpened,
  Usage
);
export type RunEvent = typeof RunEvent.Type;

export const Envelope = Schema.Struct({
  runId: AgentRunId,
  seq: Schema.Int,
  at: Schema.Date,
  event: RunEvent,
});
export type Envelope = typeof Envelope.Type;

export const RUN_EVENT = "run";

export const encodeEnvelope = (envelope: Envelope) =>
  JSON.stringify(Schema.encodeSync(Envelope)(envelope));

export const decodeEnvelope = Schema.decodeUnknownOption(
  Schema.parseJson(Envelope)
);
