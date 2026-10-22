import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
} from "@effect/platform";
import { Context, Schema } from "effect";
import { AttachmentsTooLarge, InvalidAttachment } from "./attachment";
import { CalendarPushHeaders } from "./calendar";
import {
  NoOrganization,
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "./errors";
import {
  AiSettings,
  ComposeCreate,
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
  DraftEditRequest,
  DraftId,
  Folder,
  InboxTab,
  LabelPreview,
  ReplyRequest,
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
import { InvalidSendTime, SendAccepted, SendOptions } from "./outbox";
import { ComposeSenders, InvalidSender } from "./send-as";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "./send-errors";

export interface Session {
  readonly organizationId: string;
  readonly userId: string;
}

export class CurrentSession extends Context.Tag(
  "@avazal/schema/CurrentSession"
)<CurrentSession, Session>() {}

export class Authentication extends HttpApiMiddleware.Tag<Authentication>()(
  "Authentication",
  {
    failure: Schema.Union(HttpApiError.Unauthorized, NoOrganization),
    provides: CurrentSession,
  }
) {}

export const MailHint = Schema.Struct({
  accountId: Schema.String,
  seq: Schema.Number,
});
export type MailHint = typeof MailHint.Type;

export const StoredMailEvent = Schema.Struct({
  seq: Schema.Number,
  type: Schema.String,
  payload: Schema.Unknown,
  createdAt: Schema.Date,
});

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

const DraftPath = Schema.Struct({ draftId: DraftId });
const ThreadPath = Schema.Struct({ threadId: Schema.String });

export class DraftsApi extends HttpApiGroup.make("drafts")
  .add(
    HttpApiEndpoint.post("request", "/v1/mail/threads/:threadId/draft")
      .setPath(ThreadPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.put("edit", "/v1/mail/drafts/:draftId")
      .setPath(DraftPath)
      .setPayload(DraftEditRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("discard", "/v1/mail/drafts/:draftId/discard")
      .setPath(DraftPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("keep", "/v1/mail/drafts/:draftId/keep")
      .setPath(DraftPath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("reply", "/v1/mail/threads/:threadId/reply")
      .setPath(ThreadPath)
      .setPayload(ReplyRequest)
      .addSuccess(SendAccepted, { status: 202 })
      .addError(RecipientSuppressed)
      .addError(SenderAuthFailing)
      .addError(SendLimitReached)
      .addError(AttachmentBlocked)
      .addError(SendNeedsConfirmation)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.BadRequest)
      .addError(HttpApiError.Conflict)
      .addError(InvalidSendTime)
      .addError(AttachmentsTooLarge)
      .addError(InvalidAttachment)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.get("settings", "/v1/mail/settings/ai").addSuccess(
      AiSettings
    )
  )
  .add(
    HttpApiEndpoint.put("updateSettings", "/v1/mail/settings/ai")
      .setPayload(AiSettings)
      .addSuccess(AiSettings)
  )
  .middleware(Authentication) {}

export class NoMailbox extends Schema.TaggedError<NoMailbox>()(
  "NoMailbox",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

export class InvalidRecipients extends Schema.TaggedError<InvalidRecipients>()(
  "InvalidRecipients",
  { invalid: Schema.Array(Schema.String) },
  HttpApiSchema.annotations({ status: 400 })
) {}

const ComposePath = Schema.Struct({ composeId: ComposeDraftId });

export const ForwardRequest = Schema.Struct({
  timeZone: Schema.optional(Schema.String),
});
export type ForwardRequest = typeof ForwardRequest.Type;

export class ComposeApi extends HttpApiGroup.make("compose")
  .add(
    HttpApiEndpoint.get("list", "/v1/mail/compose").addSuccess(
      Schema.Array(ComposeDraft)
    )
  )
  .add(
    HttpApiEndpoint.post("create", "/v1/mail/compose")
      .setPayload(ComposeCreate)
      .addSuccess(ComposeDraft, { status: 201 })
      .addError(NoMailbox)
  )
  .add(
    HttpApiEndpoint.post("forward", "/v1/mail/messages/:messageId/forward")
      .setPath(Schema.Struct({ messageId: Schema.String }))
      .setPayload(ForwardRequest)
      .addSuccess(ComposeCreate)
      .addError(HttpApiError.NotFound)
      .addError(NoMailbox)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.get("get", "/v1/mail/compose/:composeId")
      .setPath(ComposePath)
      .addSuccess(ComposeDraft)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.put("save", "/v1/mail/compose/:composeId")
      .setPath(ComposePath)
      .setPayload(ComposeFields)
      .addSuccess(ComposeDraft)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.del("remove", "/v1/mail/compose/:composeId")
      .setPath(ComposePath)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.get("senders", "/v1/mail/send-as")
      .setUrlParams(
        Schema.Struct({ accountId: Schema.optional(Schema.String) })
      )
      .addSuccess(ComposeSenders)
      .addError(NoMailbox)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.post("send", "/v1/mail/compose/:composeId/send")
      .setPath(ComposePath)
      .setPayload(SendOptions)
      .addSuccess(SendAccepted, { status: 202 })
      .addError(RecipientSuppressed)
      .addError(SenderAuthFailing)
      .addError(SendLimitReached)
      .addError(AttachmentBlocked)
      .addError(SendNeedsConfirmation)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Conflict)
      .addError(InvalidRecipients)
      .addError(InvalidSender)
      .addError(InvalidSendTime)
      .addError(AttachmentsTooLarge)
      .addError(InvalidAttachment)
      .addError(NoMailbox)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
  )
  .middleware(Authentication) {}

export const PushEnvelope = Schema.Struct({
  message: Schema.Struct({
    data: Schema.String,
    messageId: Schema.optional(Schema.String),
  }),
  subscription: Schema.optional(Schema.String),
});

export class WebhooksApi extends HttpApiGroup.make("webhooks")
  .add(
    HttpApiEndpoint.post("gmail", "/webhooks/gmail")
      .setPayload(PushEnvelope)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.Unauthorized)
  )
  .add(
    HttpApiEndpoint.post("calendar", "/webhooks/calendar")
      .setHeaders(CalendarPushHeaders)
      .addSuccess(HttpApiSchema.Empty(200))
  ) {}
