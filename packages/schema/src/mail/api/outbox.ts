import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import { FeatureAccess } from "../../workspace-features";
import { ComposeDraft, ThreadDraft } from "../ai";
import { ReceivedAttachment } from "../content/attachment";
import {
  InvalidSendTime,
  OutboxId,
  OutboxSource,
  OutboxStatus,
  RescheduleRequest,
  SendFailure,
} from "../sending/outbox";
import { Recipient } from "../sending/recipient";

export const ScheduledSend = Schema.Struct({
  id: OutboxId,
  accountId: Schema.String,
  source: OutboxSource,
  sourceId: Schema.String,
  status: OutboxStatus,
  sendAt: Schema.Date,
  subject: Schema.String,
  to: Schema.Array(Recipient),
  body: Schema.String,
  attachments: Schema.optionalWith(Schema.Array(ReceivedAttachment), {
    default: () => [],
  }),
  error: Schema.NullOr(SendFailure),
});
export type ScheduledSend = typeof ScheduledSend.Type;

export const RestoredDraft = Schema.Union(
  Schema.Struct({
    source: Schema.Literal("compose"),
    draft: ComposeDraft,
  }),
  Schema.Struct({
    source: Schema.Literal("draft"),
    threadId: Schema.String,
    draft: ThreadDraft,
  })
);
export type RestoredDraft = typeof RestoredDraft.Type;

export class AlreadySent extends Schema.TaggedError<AlreadySent>()(
  "AlreadySent",
  {
    message: Schema.optionalWith(Schema.String, {
      default: () => "This email already left the outbox",
    }),
    status: OutboxStatus,
  },
  HttpApiSchema.annotations({ status: 409 })
) {}

const OutboxPath = Schema.Struct({ outboxId: OutboxId });

export class OutboxApi extends HttpApiGroup.make("outbox")
  .add(
    HttpApiEndpoint.post("cancel", "/v1/mail/outbox/:outboxId/cancel")
      .setPath(OutboxPath)
      .addSuccess(RestoredDraft)
      .addError(HttpApiError.NotFound)
      .addError(AlreadySent)
  )
  .add(
    HttpApiEndpoint.post("reschedule", "/v1/mail/outbox/:outboxId/reschedule")
      .setPath(OutboxPath)
      .setPayload(RescheduleRequest)
      .addSuccess(ScheduledSend)
      .addError(HttpApiError.NotFound)
      .addError(AlreadySent)
      .addError(InvalidSendTime)
  )
  .add(
    HttpApiEndpoint.post("sendNow", "/v1/mail/outbox/:outboxId/send-now")
      .setPath(OutboxPath)
      .addSuccess(ScheduledSend)
      .addError(HttpApiError.NotFound)
      .addError(AlreadySent)
  )
  .add(
    HttpApiEndpoint.get("scheduled", "/v1/mail/outbox")
      .setUrlParams(Schema.Struct({ status: Schema.Literal("scheduled") }))
      .addSuccess(Schema.Array(ScheduledSend))
  )
  .middleware(FeatureAccess("gmail")) {}
