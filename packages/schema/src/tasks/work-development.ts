import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../authentication";
import { ChatRejected } from "../chat/api/chat";
import { ConversationId } from "../chat/ids";
import { WorkItemId } from "./work";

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

const path = Schema.Struct({ id: WorkItemId });
const scope = Schema.Struct({ conversationId: ConversationId });
const development = "/v1/work/items/:id/development";

export class WorkDevelopmentApi extends HttpApiGroup.make("workDevelopment")
  .add(
    HttpApiEndpoint.get("read", development)
      .setPath(path)
      .setUrlParams(scope)
      .addSuccess(WorkDevelopmentDetail)
  )
  .add(
    HttpApiEndpoint.put("link", development)
      .setPath(path)
      .setPayload(
        Schema.Struct({
          ...scope.fields,
          url: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(2048)),
          expectedVersion: Schema.NullOr(Schema.NonNegativeInt),
        })
      )
      .addSuccess(WorkDevelopment)
  )
  .add(
    HttpApiEndpoint.put("choose", "/v1/work/items/:id/development/pull")
      .setPath(path)
      .setPayload(
        Schema.Struct({
          ...scope.fields,
          pullId: Schema.NonEmptyTrimmedString,
          expectedVersion: Schema.NonNegativeInt,
        })
      )
      .addSuccess(WorkDevelopment)
  )
  .add(
    HttpApiEndpoint.del("unlink", development)
      .setPath(path)
      .setUrlParams(
        Schema.Struct({
          ...scope.fields,
          expectedVersion: Schema.NumberFromString.pipe(
            Schema.int(),
            Schema.nonNegative()
          ),
        })
      )
  )
  .add(
    HttpApiEndpoint.post("suggest", "/v1/work/items/:id/development/suggestion")
      .setPath(path)
      .setPayload(scope)
      .addSuccess(Schema.NullOr(WorkDevelopmentSuggestion))
  )
  .add(
    HttpApiEndpoint.put(
      "decideSuggestion",
      "/v1/work/items/:id/development/suggestion"
    )
      .setPath(path)
      .setPayload(
        Schema.Struct({
          ...scope.fields,
          id: Schema.UUID,
          accept: Schema.Boolean,
        })
      )
      .addSuccess(Schema.NullOr(WorkDevelopment))
  )
  .addError(HttpApiError.NotFound)
  .addError(HttpApiError.BadRequest)
  .addError(HttpApiError.Conflict)
  .addError(HttpApiError.Forbidden)
  .addError(HttpApiError.ServiceUnavailable)
  .addError(ChatRejected)
  .middleware(Authentication) {}
