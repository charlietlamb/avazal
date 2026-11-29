import { Schema } from "effect";

export const WorkPull = Schema.Struct({
  id: Schema.String,
  number: Schema.Positive.pipe(Schema.int()),
  url: Schema.String,
  base: Schema.String,
  head: Schema.String,
  headRepositoryId: Schema.NullOr(Schema.String),
  headSha: Schema.String,
  createdAt: Schema.optional(Schema.String),
  state: Schema.Literal("open", "closed", "merged"),
  mergedAt: Schema.NullOr(Schema.String),
  mergeSha: Schema.NullOr(Schema.String),
});
export type WorkPull = typeof WorkPull.Type;

export const WorkDevelopment = Schema.Struct({
  kind: Schema.Literal("branch", "pull"),
  url: Schema.String,
  repository: Schema.String,
  branch: Schema.String,
  branchesDeleted: Schema.Boolean,
  branchAbsenceVerified: Schema.optional(Schema.Boolean),
  automaticallySelected: Schema.optional(Schema.Boolean),
  selectionDisputed: Schema.optional(Schema.Boolean),
  linkedHeadSha: Schema.optional(Schema.String),
  linkedCreationId: Schema.optional(Schema.Number),
  attention: Schema.optional(Schema.Literal("grant", "identity", "target")),
  pulls: Schema.Array(WorkPull),
  selectedPullId: Schema.NullOr(Schema.String),
  version: Schema.NonNegativeInt,
});
export type WorkDevelopment = typeof WorkDevelopment.Type;

export const WorkDevelopmentDetail = Schema.NullOr(
  Schema.Union(
    WorkDevelopment,
    Schema.Struct({
      kind: Schema.Literal("unavailable"),
      version: Schema.NonNegativeInt,
    })
  )
);
export type WorkDevelopmentDetail = typeof WorkDevelopmentDetail.Type;

export const WorkDevelopmentSuggestion = Schema.Struct({
  id: Schema.UUID,
  pull: WorkPull,
  repository: Schema.String,
});
export type WorkDevelopmentSuggestion = typeof WorkDevelopmentSuggestion.Type;
