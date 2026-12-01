import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  Folder,
  InboxTab,
  ThreadActionRequest,
  ThreadDetail,
} from "../../mail/ai";
import {
  InboxPage,
  THREAD_DETAILS_LIMIT,
  ThreadDetails,
  ThreadKey,
} from "../../mail/api/inbox";
import { FeatureAccess } from "../workspace-features";

export class InboxApi extends HttpApiGroup.make("inbox")
  .add(
    HttpApiEndpoint.get("threads", "/v1/mail/threads")
      .setUrlParams(
        Schema.Struct({
          tab: Schema.optionalWith(InboxTab, { default: () => "all" }),
          folder: Schema.optional(Folder),
          mailbox: Schema.optional(Schema.NonEmptyString),
          limit: Schema.optionalWith(
            Schema.NumberFromString.pipe(Schema.int(), Schema.positive()),
            { default: () => 100 }
          ),
          after: Schema.optional(Schema.parseJson(ThreadKey)),
        })
      )
      .addSuccess(InboxPage)
  )
  .add(
    HttpApiEndpoint.get("threadDetails", "/v1/mail/thread-details")
      .setUrlParams(
        Schema.Struct({
          ids: Schema.split(",").pipe(
            Schema.compose(
              Schema.Array(Schema.NonEmptyString).pipe(
                Schema.minItems(1),
                Schema.maxItems(THREAD_DETAILS_LIMIT)
              )
            )
          ),
        })
      )
      .addSuccess(ThreadDetails)
  )
  .add(
    HttpApiEndpoint.get("thread", "/v1/mail/threads/:threadId")
      .setPath(Schema.Struct({ threadId: Schema.String }))
      .addSuccess(ThreadDetail)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("act", "/v1/mail/threads/:threadId/actions")
      .setPath(Schema.Struct({ threadId: Schema.String }))
      .setPayload(ThreadActionRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(FeatureAccess("gmail")) {}
