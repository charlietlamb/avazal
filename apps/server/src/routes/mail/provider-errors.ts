import type {
  AttachmentsOverLimit,
  AttachmentUnavailable,
} from "@avazal/mail/domain/attachment";
import type { InvalidSendTime as SendTimeRejected } from "@avazal/mail/domain/outbox/outbox";
import { RateLimited, ReconnectRequired } from "@avazal/schema/errors";
import {
  AttachmentsTooLarge,
  InvalidAttachment,
} from "@avazal/schema/mail/content/attachment";
import { InvalidSendTime } from "@avazal/schema/mail/sending/outbox";
import type {
  AuthRevoked,
  RateLimited as ProviderRateLimited,
} from "@avazal/schema/providers/errors";
import { Duration, Effect } from "effect";
import { unreachable } from "../../http/api-errors";

const gmailUnreachable = unreachable("Gmail is not reachable right now");

const reconnectRequired = () =>
  Effect.fail(new ReconnectRequired({ message: "Gmail needs reconnecting" }));

export const gmailFailures = {
  AuthRevoked: (_: AuthRevoked) => reconnectRequired(),
  RateLimited: ({ retryAfter }: ProviderRateLimited) =>
    Effect.fail(
      new RateLimited({
        message: "Gmail is rate limiting requests",
        retryAfterSeconds: Math.ceil(Duration.toSeconds(retryAfter)),
      })
    ),
  Transient: gmailUnreachable,
  ProviderUnavailable: gmailUnreachable,
};

export const attachmentsTooLarge = ({ size, limit }: AttachmentsOverLimit) =>
  Effect.fail(new AttachmentsTooLarge({ size, limit }));

export const invalidSendTime = ({ reason }: SendTimeRejected) =>
  Effect.fail(new InvalidSendTime({ reason }));

export const sendFailures = {
  MailboxNeedsReconnect: reconnectRequired,
  InvalidSendTime: invalidSendTime,
  AttachmentsOverLimit: attachmentsTooLarge,
  AttachmentUnavailable: ({ filename }: AttachmentUnavailable) =>
    Effect.fail(new InvalidAttachment({ filename })),
};
