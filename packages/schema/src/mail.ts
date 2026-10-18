import {
  HttpApi,
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiMiddleware,
  HttpApiSchema,
} from "@effect/platform";
import { Context, Schema } from "effect";
import {
  SenderOverrideRequest,
  Tab,
  TabCounts,
  ThreadDetail,
  ThreadRow,
} from "./mail-ai";

export interface Session {
  readonly organizationId: string;
  readonly userId: string;
}

export class CurrentSession extends Context.Tag(
  "@avazal/schema/CurrentSession"
)<CurrentSession, Session>() {}

export class Authentication extends HttpApiMiddleware.Tag<Authentication>()(
  "Authentication",
  { failure: HttpApiError.Unauthorized, provides: CurrentSession }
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

export const InboxMailbox = Schema.Struct({
  id: Schema.String,
  email: Schema.NullOr(Schema.String),
  status: Schema.String,
  statusReason: Schema.NullOr(Schema.String),
});
export type InboxMailbox = typeof InboxMailbox.Type;

export const InboxPage = Schema.Struct({
  mailboxes: Schema.Array(InboxMailbox),
  threads: Schema.Array(ThreadRow),
  counts: TabCounts,
});
export type InboxPage = typeof InboxPage.Type;

export class InboxApi extends HttpApiGroup.make("inbox")
  .add(
    HttpApiEndpoint.get("threads", "/v1/mail/threads")
      .setUrlParams(
        Schema.Struct({
          tab: Schema.optionalWith(Tab, { default: () => "needs_reply" }),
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
    HttpApiEndpoint.put("senderOverride", "/v1/mail/senders/:email/override")
      .setPath(Schema.Struct({ email: Schema.String }))
      .setPayload(SenderOverrideRequest)
      .addSuccess(HttpApiSchema.NoContent)
      .addError(HttpApiError.NotFound)
  )
  .middleware(Authentication) {}

export const PushEnvelope = Schema.Struct({
  message: Schema.Struct({
    data: Schema.String,
    messageId: Schema.optional(Schema.String),
  }),
  subscription: Schema.optional(Schema.String),
});

export class WebhooksApi extends HttpApiGroup.make("webhooks").add(
  HttpApiEndpoint.post("gmail", "/webhooks/gmail")
    .setPayload(PushEnvelope)
    .addSuccess(HttpApiSchema.NoContent)
    .addError(HttpApiError.Unauthorized)
) {}

export class AvazalApi extends HttpApi.make("avazal")
  .add(InboxApi)
  .add(MailEventsApi)
  .add(WebhooksApi) {}
