import { HttpApiEndpoint, HttpApiError, HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import {
  PermissionRequired,
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "../../errors";
import { Authentication } from "../../principal";
import { OptionalViewerTimeZone } from "../../time/time-zone";
import { ComposeDraftId, ReplyRequest } from "../ai";
import { NoMailbox } from "../api/compose";
import { InvalidRecipients } from "../api/drafts";
import { Capability, DomainHealth, SendVerdict } from "./deliverability";
import { InvalidSender } from "./send-as";

export const VerdictRequest = Schema.Union(
  Schema.TaggedStruct("compose", {
    composeId: ComposeDraftId,
    timeZone: OptionalViewerTimeZone,
  }),
  Schema.TaggedStruct("reply", { threadId: Schema.String, reply: ReplyRequest })
);
export type VerdictRequest = typeof VerdictRequest.Type;

export const PermissionRequest = Schema.Struct({
  accountId: Schema.optional(Schema.String),
  capability: Capability,
});
export type PermissionRequest = typeof PermissionRequest.Type;

export const WarmUpRequest = Schema.Struct({ enabled: Schema.Boolean });
export type WarmUpRequest = typeof WarmUpRequest.Type;

const DomainPath = Schema.Struct({ domain: Schema.String });
const TimeZoneParams = Schema.Struct({
  timeZone: OptionalViewerTimeZone,
});

export class SendingHealthApi extends HttpApiGroup.make("sendingHealth")
  .add(
    HttpApiEndpoint.get("overview", "/v1/mail/sending-health")
      .setUrlParams(TimeZoneParams)
      .addSuccess(Schema.Array(DomainHealth))
  )
  .add(
    HttpApiEndpoint.post("check", "/v1/mail/sending-health/:domain/check")
      .setPath(DomainPath)
      .setUrlParams(TimeZoneParams)
      .addSuccess(DomainHealth)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("warmUp", "/v1/mail/sending-health/:domain/warm-up")
      .setPath(DomainPath)
      .setUrlParams(TimeZoneParams)
      .setPayload(WarmUpRequest)
      .addSuccess(DomainHealth)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
  )
  .add(
    HttpApiEndpoint.post(
      "postmaster",
      "/v1/mail/sending-health/:domain/postmaster"
    )
      .setPath(DomainPath)
      .setUrlParams(TimeZoneParams)
      .addSuccess(DomainHealth)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.Forbidden)
      .addError(PermissionRequired)
      .addError(ReconnectRequired)
      .addError(ServerUnreachable)
  )
  .add(
    HttpApiEndpoint.post(
      "requestPermission",
      "/v1/mail/sending-health/permissions"
    )
      .setPayload(PermissionRequest)
      .addSuccess(Schema.Void)
      .addError(HttpApiError.NotFound)
  )
  .add(
    HttpApiEndpoint.post("verdict", "/v1/mail/sending-health/verdict")
      .setPayload(VerdictRequest)
      .addSuccess(SendVerdict)
      .addError(HttpApiError.NotFound)
      .addError(HttpApiError.BadRequest)
      .addError(HttpApiError.Conflict)
      .addError(InvalidRecipients)
      .addError(InvalidSender)
      .addError(NoMailbox)
      .addError(ReconnectRequired)
      .addError(RateLimited)
      .addError(ServerUnreachable)
  )
  .middleware(Authentication) {}
