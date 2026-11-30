import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  AlreadySent,
  RestoredDraft,
  ScheduledSend,
} from "../../mail/api/outbox";
import {
  InvalidSendTime,
  OutboxId,
  RescheduleRequest,
} from "../../mail/sending/outbox";
import { FeatureAccess } from "../workspace-features";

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
