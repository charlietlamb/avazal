import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { Authentication } from "../../principal";
import {
  Folder,
  InboxTab,
  SenderOverrideRequest,
  SmartLabel,
  SmartLabelId,
  TabCounts,
  ThreadActionRequest,
  ThreadDetail,
  ThreadRow,
} from "../ai";

export const SortProgress = Schema.Struct({
  sorted: Schema.Number,
  total: Schema.Number,
});
export type SortProgress = typeof SortProgress.Type;

export const MailProviderId = Schema.Literal("gmail", "sandbox");

export const InboxMailbox = Schema.Struct({
  id: Schema.String,
  email: Schema.NullOr(Schema.String),
  status: Schema.String,
  statusReason: Schema.NullOr(Schema.String),
  sorting: Schema.NullOr(SortProgress),
});
export type InboxMailbox = typeof InboxMailbox.Type;

export const InboxPage = Schema.Struct({
  mailboxes: Schema.Array(InboxMailbox),
  threads: Schema.Array(ThreadRow),
  counts: TabCounts,
  unreadCounts: TabCounts,
  labels: Schema.Array(SmartLabel),
  labelCounts: Schema.Record({ key: SmartLabelId, value: Schema.Number }),
  labelUnreadCounts: Schema.Record({
    key: SmartLabelId,
    value: Schema.Number,
  }),
  drafts: Schema.Number,
  rescue: Schema.Number,
});
export type InboxPage = typeof InboxPage.Type;

export const THREAD_DETAILS_LIMIT = 25;

export const ThreadDetails = Schema.Array(ThreadDetail);
export type ThreadDetails = typeof ThreadDetails.Type;

export const ThreadKey = Schema.Struct({
  lastMessageAt: Schema.Date,
  id: Schema.String,
});
export type ThreadKey = typeof ThreadKey.Type;

export class InboxApi extends HttpApiGroup.make("inbox")
  .add(
    HttpApiEndpoint.get("threads", "/v1/mail/threads")
      .setUrlParams(
        Schema.Struct({
          tab: Schema.optionalWith(InboxTab, { default: () => "all" }),
          label: Schema.optional(SmartLabelId),
          folder: Schema.optional(Folder),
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
  .add(
    HttpApiEndpoint.put("senderOverride", "/v1/mail/senders/:email/override")
      .setPath(Schema.Struct({ email: Schema.String }))
      .setPayload(SenderOverrideRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}
