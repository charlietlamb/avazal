import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ChatRejected } from "../../chat/api/chat";
import { ConversationId } from "../../chat/ids";
import { describedId } from "../../ids/prefixed-id";
import { WorkItemId } from "../../tasks/work";
import {
  WorkDevelopment,
  WorkDevelopmentDetail,
  WorkDevelopmentSuggestion,
} from "../../tasks/work-development";
import { Authentication } from "../authentication";

const path = Schema.Struct({ id: WorkItemId });
const scope = Schema.Struct({ conversationId: ConversationId });
const development = "/v1/work/items/:id/development";

export const DevelopmentLink = Schema.Struct({
  ...scope.fields,
  url: Schema.NonEmptyTrimmedString.pipe(Schema.maxLength(2048)),
  expectedVersion: Schema.NullOr(Schema.NonNegativeInt),
});

export const PullChoice = Schema.Struct({
  ...scope.fields,
  pullId: describedId(
    Schema.NonEmptyTrimmedString,
    "A pull request id from development.pulls in work_get."
  ),
  expectedVersion: Schema.NonNegativeInt,
});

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
      .setPayload(DevelopmentLink)
      .addSuccess(WorkDevelopment)
  )
  .add(
    HttpApiEndpoint.put("choose", "/v1/work/items/:id/development/pull")
      .setPath(path)
      .setPayload(PullChoice)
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
