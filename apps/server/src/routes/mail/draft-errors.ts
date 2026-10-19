import type { ReplySender } from "@avazal/ai/send-reply";
import { ReconnectRequired } from "@avazal/schema/errors";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";
import { invalidSendTime } from "./outbox-errors";
import { sendRefused, sendUnconfirmed } from "./send-check-errors";
import {
  gmailRateLimited,
  gmailRevoked,
  gmailUnreachable,
} from "./send-errors";

type ReplyError = Effect.Effect.Error<
  ReturnType<(typeof ReplySender.Service)["reply"]>
>;

export const draftMissing = () => Effect.fail(new HttpApiError.NotFound());

export const replyFailure = Match.type<ReplyError>().pipe(
  Match.tagsExhaustive({
    ReplyThreadNotFound: draftMissing,
    GapsUnfilled: () => Effect.fail(new HttpApiError.BadRequest()),
    DraftConflict: () => Effect.fail(new HttpApiError.Conflict()),
    MailboxNeedsReconnect: () => Effect.fail(new ReconnectRequired()),
    InvalidSendTime: invalidSendTime,
    SendRefused: sendRefused,
    SendUnconfirmed: sendUnconfirmed,
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);
