import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import { describedId } from "../../ids/prefixed-id";
import { WorkItemPath, WorkItemScope } from "../../tasks/work";
import {
  WorkDevelopment,
  WorkDevelopmentDetail,
  WorkDevelopmentSuggestion,
} from "../../tasks/work-development";
import { Authentication } from "../authentication";

const development = "/v1/work/items/:id/development";

export const DevelopmentLink = Schema.Struct({
  ...WorkItemScope.fields,
  url: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(2048)),
  expectedVersion: Schema.NullOr(Schema.NonNegativeInt),
});

export const PullChoice = Schema.Struct({
  ...WorkItemScope.fields,
  pullId: describedId(
    Schema.NonEmptyTrimmedString,
    "A pull request id from development.pulls in work_get."
  ),
  expectedVersion: Schema.NonNegativeInt,
});

export class WorkDevelopmentApi extends HttpApiGroup.make("workDevelopment")
  .add(
    HttpApiEndpoint.get("read", development)
      .setPath(WorkItemPath)
      .setUrlParams(WorkItemScope)
      .addSuccess(WorkDevelopmentDetail)
  )
  .add(
    HttpApiEndpoint.put("link", development)
      .setPath(WorkItemPath)
      .setPayload(DevelopmentLink)
      .addSuccess(WorkDevelopment)
  )
  .add(
    HttpApiEndpoint.put("choose", "/v1/work/items/:id/development/pull")
      .setPath(WorkItemPath)
      .setPayload(PullChoice)
      .addSuccess(WorkDevelopment)
  )
  .add(
    HttpApiEndpoint.del("unlink", development)
      .setPath(WorkItemPath)
      .setUrlParams(
        Schema.Struct({
          ...WorkItemScope.fields,
          expectedVersion: Schema.NumberFromString.pipe(
            Schema.int(),
            Schema.nonNegative()
          ),
        })
      )
  )
  .add(
    HttpApiEndpoint.post("suggest", "/v1/work/items/:id/development/suggestion")
      .setPath(WorkItemPath)
      .setPayload(WorkItemScope)
      .addSuccess(Schema.NullOr(WorkDevelopmentSuggestion))
  )
  .add(
    HttpApiEndpoint.put(
      "decideSuggestion",
      "/v1/work/items/:id/development/suggestion"
    )
      .setPath(WorkItemPath)
      .setPayload(
        Schema.Struct({
          ...WorkItemScope.fields,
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
