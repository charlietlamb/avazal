import { Schema } from "effect";
import { describedId } from "../ids/prefixed-id";
import { WorkItemScope } from "./work";

export const WorkCompletionRequestId = Schema.UUID.pipe(
  Schema.brand("WorkCompletionRequestId")
).annotations({ identifier: "UUID" });
export type WorkCompletionRequestId = typeof WorkCompletionRequestId.Type;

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
  id: describedId(
    WorkCompletionRequestId,
    "The request that set completion. Pass the same requestId to work_complete to retry it."
  ),
  version: describedId(
    Schema.Positive.pipe(Schema.int()),
    "Rises with every completion change. Pass it to work_complete as expectedVersion."
  ),
  desired: Schema.Boolean,
  state: WorkCompletionState,
  origin: WorkCompletionOrigin,
  pullNumber: Schema.NullOr(
    describedId(
      Schema.Positive.pipe(Schema.int()),
      "The merged pull request that completed the item, if one did."
    )
  ),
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

export const WorkCompletionRequest = Schema.Struct({
  ...WorkItemScope.fields,
  requestId: WorkCompletionRequestId,
  desired: Schema.Boolean,
  expectedVersion: Schema.NonNegativeInt,
  repair: Schema.optional(WorkCompletionRequestId),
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
