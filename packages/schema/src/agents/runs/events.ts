import { Risk } from "@avazal/agent-api/risk";
import { Schema } from "effect";
import { ArtifactId, ArtifactItem, ArtifactKind } from "./artifacts";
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
  "cancelled",
  "undone"
);
export type RunState = typeof RunState.Type;

export const FINAL_STATES = [
  "done",
  "failed",
  "cancelled",
  "undone",
] as const satisfies readonly RunState[];

const FINAL: ReadonlySet<RunState> = new Set(FINAL_STATES);

export const isFinal = (state: RunState) => FINAL.has(state);

export const nextRunState = (current: RunState, next: RunState): RunState => {
  if (!isFinal(current)) {
    return next;
  }
  return current === "done" && next === "undone" ? next : current;
};

export const OperationName = Schema.String.pipe(
  Schema.pattern(/^[a-z]+_[a-z_]+$/)
).annotations({
  identifier: "OperationName",
  description: "An Avazal tool name, e.g. messages_send.",
});
export type OperationName = typeof OperationName.Type;

export const ToolInput = Schema.Record({
  key: Schema.String,
  value: Schema.Unknown,
});
export type ToolInput = typeof ToolInput.Type;

export const WebUrl = Schema.String.pipe(Schema.pattern(/^https?:\/\//));

export const AskAction = Schema.Struct({
  tool: OperationName,
  input: ToolInput,
});
export type AskAction = typeof AskAction.Type;

export const AskDecision = Schema.Literal(
  "approved",
  "edited",
  "dismissed",
  "replied"
);
export type AskDecision = typeof AskDecision.Type;

export const UndoToken = Schema.Struct({
  tool: OperationName,
  ref: Schema.String,
});
export type UndoToken = typeof UndoToken.Type;

export const Outcome = Schema.Struct({
  label: Schema.String.pipe(Schema.maxLength(80)),
  url: Schema.optional(WebUrl),
});
export type Outcome = typeof Outcome.Type;

export const ReportStatus = Schema.Literal("done", "needs_you", "failed");
export type ReportStatus = typeof ReportStatus.Type;

export const ReportFields = Schema.Struct({
  summary: Schema.String.pipe(Schema.maxLength(140)),
  status: ReportStatus,
  outcomes: Schema.Array(Outcome).pipe(Schema.maxItems(10)),
});
export type ReportFields = typeof ReportFields.Type;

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
  risk: Schema.optional(Risk),
  undo: Schema.optional(UndoToken),
});

export const Asked = Schema.TaggedStruct("Asked", {
  questionId: Schema.String,
  text: Schema.String,
  options: Schema.Array(QuestionOption),
  detail: Schema.optional(Schema.String),
  link: Schema.optional(WebUrl),
  action: Schema.optional(AskAction),
});

export const Answered = Schema.TaggedStruct("Answered", {
  questionId: Schema.String,
  answer: Schema.String,
  by: Schema.String,
  decision: Schema.optional(AskDecision),
});

export const Reported = Schema.TaggedStruct("Reported", {
  ...ReportFields.fields,
  source: Schema.Literal("agent", "fallback"),
});

export const Undone = Schema.TaggedStruct("Undone", {
  stepId: Schema.String,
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

export const ArtifactAdded = Schema.TaggedStruct("Artifact", {
  artifactId: ArtifactId,
  kind: ArtifactKind,
  title: Schema.String,
  items: Schema.Array(ArtifactItem),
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
  ArtifactAdded,
  Usage,
  Reported,
  Undone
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
