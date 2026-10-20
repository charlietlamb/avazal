import type { Compose } from "@avazal/ai/compose";
import type { ForwardCompose } from "@avazal/ai/forward-compose";
import { ReconnectRequired } from "@avazal/schema/errors";
import { InvalidRecipients, NoMailbox } from "@avazal/schema/mail";
import { InvalidSender } from "@avazal/schema/send-as";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";
import {
  attachmentsTooLarge,
  attachmentUnavailable,
} from "./attachment-errors";
import { invalidSendTime } from "./outbox-errors";
import { sendRefused, sendUnconfirmed } from "./send-check-errors";
import {
  gmailRateLimited,
  gmailRevoked,
  gmailUnreachable,
} from "./send-errors";

type ComposeSendError = Effect.Effect.Error<
  ReturnType<(typeof Compose.Service)["send"]>
>;

type ForwardError = Effect.Effect.Error<
  ReturnType<(typeof ForwardCompose.Service)["forward"]>
>;

type ComposeSendersError = Effect.Effect.Error<
  ReturnType<(typeof Compose.Service)["senders"]>
>;

export const composeMissing = () => Effect.fail(new HttpApiError.NotFound());

export const senderMissing = () => Effect.fail(new NoMailbox());

export const composeSendFailure = Match.type<ComposeSendError>().pipe(
  Match.tagsExhaustive({
    ComposeNotFound: composeMissing,
    SenderMailboxMissing: senderMissing,
    ComposeSending: () => Effect.fail(new HttpApiError.Conflict()),
    RecipientsMissing: () =>
      Effect.fail(new InvalidRecipients({ invalid: [] })),
    SenderAliasMissing: ({ email }) =>
      Effect.fail(new InvalidSender({ email })),
    MailboxNeedsReconnect: () => Effect.fail(new ReconnectRequired()),
    InvalidSendTime: invalidSendTime,
    SendRefused: sendRefused,
    SendUnconfirmed: sendUnconfirmed,
    AttachmentsOverLimit: attachmentsTooLarge,
    AttachmentUnavailable: attachmentUnavailable,
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);

export const composeSendersFailure = Match.type<ComposeSendersError>().pipe(
  Match.tagsExhaustive({
    SenderMailboxMissing: senderMissing,
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);

export const forwardFailure = Match.type<ForwardError>().pipe(
  Match.tagsExhaustive({
    ForwardSourceMissing: composeMissing,
    SenderMailboxMissing: senderMissing,
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);
