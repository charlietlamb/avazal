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
import { AiSettings, DraftEditRequest, DraftId, ReplyRequest } from "../ai";
import { AttachmentsTooLarge, InvalidAttachment } from "../content/attachment";
import { InvalidSendTime, SendAccepted } from "../sending/outbox";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "../sending/send-errors";

export class InvalidRecipients extends Schema.TaggedError<InvalidRecipients>()(
  "InvalidRecipients",
  { invalid: Schema.Array(Schema.String) },
  HttpApiSchema.annotations({ status: 400 })
) {}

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
      .addError(InvalidRecipients)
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
