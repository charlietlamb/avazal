import type {
  AuthRevoked,
  RateLimited as ProviderRateLimited,
  Transient,
} from "@avazal/google-sync/errors";
import type {
  AttachmentsOverLimit,
  AttachmentUnavailable,
} from "@avazal/mail/attachment-domain";
import type {
  ProviderUnavailable,
  SendRefused,
  SendUnconfirmed,
} from "@avazal/mail/errors";
import type { InvalidSendTime as SendTimeRejected } from "@avazal/mail/outbox-domain";
import {
  AttachmentsTooLarge,
  InvalidAttachment,
} from "@avazal/schema/attachment";
import type { BlockId, SendBlock } from "@avazal/schema/deliverability";
import {
  RateLimited,
  ReconnectRequired,
  ServerUnreachable,
} from "@avazal/schema/errors";
import { InvalidSendTime } from "@avazal/schema/outbox";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "@avazal/schema/send-errors";
import { HttpApiError } from "@effect/platform";
import { Duration, Effect } from "effect";

export const notFound = () => Effect.fail(new HttpApiError.NotFound());

const gmailUnreachable = (_: Transient | ProviderUnavailable) =>
  Effect.fail(
    new ServerUnreachable({ message: "Gmail is not reachable right now" })
  );

export const dependencyUnreachable = (_: Transient) =>
  Effect.fail(
    new ServerUnreachable({
      message: "A service Avazal relies on is not responding",
    })
  );

const reconnectRequired = () => Effect.fail(new ReconnectRequired());

export const gmailFailures = {
  AuthRevoked: (_: AuthRevoked) => reconnectRequired(),
  RateLimited: ({ retryAfter }: ProviderRateLimited) =>
    Effect.fail(
      new RateLimited({
        retryAfterSeconds: Math.ceil(Duration.toSeconds(retryAfter)),
      })
    ),
  Transient: gmailUnreachable,
  ProviderUnavailable: gmailUnreachable,
};

const REFUSALS: Record<
  BlockId,
  (
    block: SendBlock
  ) =>
    | RecipientSuppressed
    | SenderAuthFailing
    | SendLimitReached
    | AttachmentBlocked
    | SendNeedsConfirmation
> = {
  recipient_suppressed: ({ message }) => new RecipientSuppressed({ message }),
  sender_auth_failing: ({ message }) => new SenderAuthFailing({ message }),
  send_limit_reached: ({ message }) => new SendLimitReached({ message }),
  blocked_attachment: ({ message }) => new AttachmentBlocked({ message }),
  recipient_domain_unreachable: (block) =>
    new SendNeedsConfirmation({ blocks: [block] }),
  unsafe_link: (block) => new SendNeedsConfirmation({ blocks: [block] }),
};

export const attachmentsTooLarge = ({ size, limit }: AttachmentsOverLimit) =>
  Effect.fail(new AttachmentsTooLarge({ size, limit }));

export const invalidSendTime = ({ reason }: SendTimeRejected) =>
  Effect.fail(new InvalidSendTime({ reason }));

export const sendFailures = {
  MailboxNeedsReconnect: reconnectRequired,
  InvalidSendTime: invalidSendTime,
  SendRefused: ({ block }: SendRefused) =>
    Effect.fail(REFUSALS[block.id](block)),
  SendUnconfirmed: ({ blocks }: SendUnconfirmed) =>
    Effect.fail(new SendNeedsConfirmation({ blocks })),
  AttachmentsOverLimit: attachmentsTooLarge,
  AttachmentUnavailable: ({ filename }: AttachmentUnavailable) =>
    Effect.fail(new InvalidAttachment({ filename })),
};
