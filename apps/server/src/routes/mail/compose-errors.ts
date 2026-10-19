import type { Compose } from "@avazal/ai/compose";
import { ReconnectRequired } from "@avazal/schema/errors";
import { InvalidRecipients, NoMailbox } from "@avazal/schema/mail";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";
import { invalidSendTime } from "./outbox-errors";
import {
  gmailRateLimited,
  gmailRevoked,
  gmailUnreachable,
} from "./send-errors";

type ComposeSendError = Effect.Effect.Error<
  ReturnType<(typeof Compose.Service)["send"]>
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
    MailboxNeedsReconnect: () => Effect.fail(new ReconnectRequired()),
    InvalidSendTime: invalidSendTime,
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);
