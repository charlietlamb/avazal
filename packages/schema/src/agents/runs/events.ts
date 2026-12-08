import { Risk } from "@avazal/agent-api/risk";
import {
  Asked as HarnessAsked,
  StepFinished as HarnessStepFinished,
  PullRequestOpened,
  RunQuestionId,
  RunStepId,
  StateChanged,
  StepOutput,
  StepStarted,
  TextDelta,
  TextDone,
  Usage,
  UserMessage,
  WebUrl,
} from "@avazal/harnesses/schema/harness-event";
import { Schema } from "effect";
import { ArtifactId, ArtifactItem, ArtifactKind } from "./artifacts";
import { AgentRunId } from "./ids";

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

export const StepFinished = Schema.Struct({
  ...HarnessStepFinished.fields,
  risk: Schema.optional(Risk),
  undo: Schema.optional(UndoToken),
});

export const Asked = Schema.Struct({
  ...HarnessAsked.fields,
  action: Schema.optional(AskAction),
  approval: Schema.optional(Schema.Literal(true)),
});

export const Answered = Schema.TaggedStruct("Answered", {
  questionId: RunQuestionId,
  answer: Schema.String,
  by: Schema.String,
  decision: Schema.optional(AskDecision),
});

export const Reported = Schema.TaggedStruct("Reported", {
  ...ReportFields.fields,
  source: Schema.Literal("agent", "fallback"),
});

export const Undone = Schema.TaggedStruct("Undone", {
  stepId: RunStepId,
  by: Schema.String,
});

export const ArtifactAdded = Schema.TaggedStruct("Artifact", {
  artifactId: ArtifactId,
  kind: ArtifactKind,
  title: Schema.String,
  items: Schema.Array(ArtifactItem),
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
