import type {
  AttachmentsOverLimit,
  AttachmentUnavailable,
} from "@avazal/mail/domain/attachment";
import type { SendRefused, SendUnconfirmed } from "@avazal/mail/domain/errors";
import type { InvalidSendTime as SendTimeRejected } from "@avazal/mail/domain/outbox/outbox";
import { RateLimited, ReconnectRequired } from "@avazal/schema/errors";
import {
  AttachmentsTooLarge,
  InvalidAttachment,
} from "@avazal/schema/mail/content/attachment";
import type {
  BlockId,
  SendBlock,
} from "@avazal/schema/mail/sending/deliverability";
import { InvalidSendTime } from "@avazal/schema/mail/sending/outbox";
import {
  AttachmentBlocked,
  RecipientSuppressed,
  SenderAuthFailing,
  SendLimitReached,
  SendNeedsConfirmation,
} from "@avazal/schema/mail/sending/send-errors";
import type {
  AuthRevoked,
  RateLimited as ProviderRateLimited,
} from "@avazal/schema/providers/errors";
import { Duration, Effect } from "effect";
import { unreachable } from "../../http/api-errors";

const gmailUnreachable = unreachable("Gmail is not reachable right now");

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
