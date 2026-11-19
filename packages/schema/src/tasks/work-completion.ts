import { Schema } from "effect";
import { ConversationId } from "../chat/ids";

export const WorkCompletionState = Schema.Literal(
  "queued",
  "applying",
  "unknown",
  "failed",
  "verified",
  "cancelled"
);
export type WorkCompletionState = typeof WorkCompletionState.Type;

export const WorkCompletionOrigin = Schema.Literal("manual", "merge", "repair");
export type WorkCompletionOrigin = typeof WorkCompletionOrigin.Type;

export const WorkCompletion = Schema.Struct({
  id: Schema.UUID,
  version: Schema.Positive.pipe(Schema.int()),
  desired: Schema.Boolean,
  state: WorkCompletionState,
  origin: WorkCompletionOrigin,
  pullNumber: Schema.NullOr(Schema.Positive.pipe(Schema.int())),
  changed: Schema.Boolean,
  inspecting: Schema.Boolean,
});
export type WorkCompletion = typeof WorkCompletion.Type;

export const WorkMergeBaseline = Schema.Struct({
  ruleRevision: Schema.NonNegativeInt,
  linkRevision: Schema.NonNegativeInt,
  repositoryId: Schema.String,
  pullId: Schema.String,
  base: Schema.String,
  head: Schema.String,
  headRepositoryId: Schema.NullOr(Schema.String),
  fieldId: Schema.String,
  boundAt: Schema.String,
});
export type WorkMergeBaseline = typeof WorkMergeBaseline.Type;

export const WorkCompletionScope = Schema.Struct({
  conversationId: ConversationId,
});

export const WorkCompletionRequest = Schema.Struct({
  ...WorkCompletionScope.fields,
  requestId: Schema.UUID,
  desired: Schema.Boolean,
  expectedVersion: Schema.NonNegativeInt,
  repair: Schema.optional(Schema.UUID),
});
export type WorkCompletionRequest = typeof WorkCompletionRequest.Type;

export const WorkCompletionStatus = Schema.Struct({
  version: Schema.NonNegativeInt,
  operation: Schema.NullOr(WorkCompletion),
  automaticEnabled: Schema.Boolean,
  writable: Schema.Boolean,
  completed: Schema.Boolean,
});
export type WorkCompletionStatus = typeof WorkCompletionStatus.Type;

export const AutomaticWorkCompletion = Schema.Struct({
  enabled: Schema.Boolean,
});
