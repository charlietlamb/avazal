import {
  HttpApiEndpoint,
  HttpApiError,
  HttpApiGroup,
  HttpApiSchema,
} from "@effect/platform";
import { Schema } from "effect";
import {
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "../../errors";
import { Authentication } from "../../principal";
import { OptionalViewerTimeZone } from "../../time/time-zone";
import {
  ComposeCreate,
  ComposeDraft,
  ComposeDraftId,
  ComposeFields,
} from "../ai";
import { AttachmentsTooLarge, InvalidAttachment } from "../content/attachment";
import { InvalidSendTime, SendAccepted, SendOptions } from "../sending/outbox";
import { ComposeSenders, InvalidSender } from "../sending/send-as";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "../sending/send-errors";
import { InvalidRecipients } from "./drafts";

export class NoMailbox extends Schema.TaggedError<NoMailbox>()(
  "NoMailbox",
  {},
  HttpApiSchema.annotations({ status: 409 })
) {}

const ComposePath = Schema.Struct({ composeId: ComposeDraftId });

export const ForwardRequest = Schema.Struct({
  timeZone: OptionalViewerTimeZone,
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
