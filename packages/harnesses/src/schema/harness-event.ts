import { Schema } from "effect";
import { Delivery } from "./harness";
import { RunImage } from "./image";
import { RunState } from "./run-state";

export const WebUrl = Schema.String.pipe(Schema.pattern(/^https?:\/\//));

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

export const RunStepId = Schema.String.pipe(Schema.brand("RunStepId"));
export type RunStepId = typeof RunStepId.Type;

export const RunQuestionId = Schema.String.pipe(Schema.brand("RunQuestionId"));
export type RunQuestionId = typeof RunQuestionId.Type;

export const StepStarted = Schema.TaggedStruct("StepStarted", {
  stepId: RunStepId,
  kind: StepKind,
  title: Schema.String,
  detail: Schema.optional(Schema.String),
});

export const StepOutput = Schema.TaggedStruct("StepOutput", {
  stepId: RunStepId,
  chunk: Schema.String,
});

export const StepFinished = Schema.TaggedStruct("StepFinished", {
  stepId: RunStepId,
  outcome: StepOutcome,
  summary: Schema.optional(Schema.String),
  title: Schema.optional(Schema.String),
});

export const Asked = Schema.TaggedStruct("Asked", {
  questionId: RunQuestionId,
  text: Schema.String,
  options: Schema.Array(QuestionOption),
  detail: Schema.optional(Schema.String),
  link: Schema.optional(WebUrl),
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

export const HarnessEvent = Schema.Union(
  TextDelta,
  TextDone,
  StepStarted,
  StepOutput,
  StepFinished,
  Asked,
  UserMessage,
  StateChanged,
  PullRequestOpened,
  Usage
);
export type HarnessEvent = typeof HarnessEvent.Type;
