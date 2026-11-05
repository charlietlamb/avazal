import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { ServerUnreachable } from "./errors";
import {
  Folder,
  InboxTab,
  LabelPreview,
  SenderOverrideRequest,
  SmartLabel,
  SmartLabelId,
  SmartLabelInput,
  TabCounts,
  ThreadActionRequest,
  ThreadDetail,
  ThreadLabelRequest,
  ThreadRow,
} from "./mail-ai";
import { Authentication } from "./principal";

export const MailHint = Schema.Struct({
  accountId: Schema.String,
  seq: Schema.Number,
});
export type MailHint = typeof MailHint.Type;

const StoredMailEvent = Schema.Struct({
  seq: Schema.Number,
  type: Schema.String,
  payload: Schema.Unknown,
  createdAt: Schema.Date,
});
export type StoredMailEvent = typeof StoredMailEvent.Type;

export const MailEventPage = Schema.Struct({
  events: Schema.Array(StoredMailEvent),
});

export class MailEventsApi extends HttpApiGroup.make("mailEvents")
  .add(HttpApiEndpoint.get("stream", "/v1/mail/events"))
  .add(
    HttpApiEndpoint.get("list", "/v1/mail/events/list")
      .setUrlParams(
        Schema.Struct({
          accountId: Schema.String,
          after: Schema.NumberFromString.pipe(
            Schema.int(),
            Schema.nonNegative()
          ),
        })
      )
      .addSuccess(MailEventPage)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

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
        })
      )
      .addSuccess(InboxPage)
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

export class LabelLimitReached extends Schema.TaggedError<LabelLimitReached>()(
  "LabelLimitReached",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class LabelNameTaken extends Schema.TaggedError<LabelNameTaken>()(
  "LabelNameTaken",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

const LabelPath = Schema.Struct({ labelId: SmartLabelId });

export class LabelsApi extends HttpApiGroup.make("labels")
  .add(
    HttpApiEndpoint.get("list", "/v1/mail/labels").addSuccess(
      Schema.Array(SmartLabel)
    )
  )
  .add(
    HttpApiEndpoint.post("create", "/v1/mail/labels")
      .setPayload(SmartLabelInput)
      .addSuccess(SmartLabel, { status: 201 })
      .addError(LabelLimitReached)
      .addError(LabelNameTaken)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.put("update", "/v1/mail/labels/:labelId")
      .setPath(LabelPath)
      .setPayload(SmartLabelInput)
      .addSuccess(SmartLabel)
      .addError(HttpApiError.NotFound)
      .addError(LabelNameTaken)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.del("remove", "/v1/mail/labels/:labelId")
      .setPath(LabelPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("preview", "/v1/mail/labels/preview")
      .setPayload(SmartLabelInput)
      .addSuccess(LabelPreview)
  )
  .add(
    HttpApiEndpoint.put(
      "applyToThread",
      "/v1/mail/threads/:threadId/labels/:labelId"
    )
      .setPath(
        Schema.Struct({ threadId: Schema.String, labelId: SmartLabelId })
      )
      .setPayload(ThreadLabelRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ServerUnreachable)
  )
  .middleware(Authentication) {}
