import type { ReplySender } from "@avazal/ai/send-reply";
import { ReconnectRequired } from "@avazal/schema/errors";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";
import { providerFailure } from "../../http/provider-errors";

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
    AuthRevoked: providerFailure,
    RateLimited: providerFailure,
    Transient: providerFailure,
    ProviderUnavailable: providerFailure,
  })
);
