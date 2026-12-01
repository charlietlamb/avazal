import { Schema } from "effect";
import { describedId } from "../ids/prefixed-id";

export const WorkPull = Schema.Struct({
  id: Schema.String.annotations({
    description:
      "A GitHub pull request, the pullId work_choose_pull takes. From work_get.",
  }),
  number: describedId(
    Schema.Positive.pipe(Schema.int()),
    "The pull request's number in its repository."
  ),
  url: Schema.String,
  base: Schema.String,
  head: Schema.String,
  headRepositoryId: Schema.NullOr(Schema.String).annotations({
    description:
      "GitHub's id for the repository the head branch is in, or null when it was deleted.",
  }),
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
  linkedCreationId: Schema.optional(
    Schema.Number.annotations({
      description:
        "Which Avazal-created branch or pull request the link came from.",
    })
  ),
  attention: Schema.optional(Schema.Literal("grant", "identity", "target")),
  pulls: Schema.Array(WorkPull),
  selectedPullId: Schema.NullOr(Schema.String).annotations({
    description:
      "The id of the pull in pulls that completes the item, or null while none is chosen.",
  }),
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
  id: describedId(
    Schema.UUID,
    "A suggested pull request link. From work_candidates."
  ),
  pull: WorkPull,
  repository: Schema.String,
});
export type WorkDevelopmentSuggestion = typeof WorkDevelopmentSuggestion.Type;
