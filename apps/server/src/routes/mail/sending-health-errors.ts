import type { Compose } from "@avazal/ai/compose";
import type { ReplySender } from "@avazal/ai/send-reply";
import type {
  PostmasterPermissionMissing,
  SendingDomainNotFound,
} from "@avazal/deliverability/errors";
import type {
  PostmasterReauth,
  PostmasterUnavailable,
} from "@avazal/deliverability/postmaster-provider";
import {
  PermissionRequired,
  ReconnectRequired,
  ServerUnreachable,
} from "@avazal/schema/errors";
import { InvalidRecipients } from "@avazal/schema/mail";
import { InvalidSender } from "@avazal/schema/send-as";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";
import { composeMissing, senderMissing } from "./compose-errors";
import {
  gmailRateLimited,
  gmailRevoked,
  gmailUnreachable,
} from "./send-errors";

export const sendingHealthFailure = Match.type<SendingDomainNotFound>().pipe(
  Match.tagsExhaustive({
    SendingDomainNotFound: () => Effect.fail(new HttpApiError.NotFound()),
  })
);

export const postmasterFailure = Match.type<
  | SendingDomainNotFound
  | PostmasterPermissionMissing
  | PostmasterReauth
  | PostmasterUnavailable
>().pipe(
  Match.tagsExhaustive({
    SendingDomainNotFound: () => Effect.fail(new HttpApiError.NotFound()),
    PostmasterPermissionMissing: ({ capability }) =>
      Effect.fail(new PermissionRequired({ capability })),
    PostmasterReauth: () => Effect.fail(new ReconnectRequired()),
    PostmasterUnavailable: () =>
      Effect.fail(
        new ServerUnreachable({
          message: "Google Postmaster is not reachable right now",
        })
      ),
  })
);

type ComposePreviewError = Effect.Effect.Error<
  ReturnType<(typeof Compose.Service)["preview"]>
>;

type ReplyPreviewError = Effect.Effect.Error<
  ReturnType<(typeof ReplySender.Service)["preview"]>
>;

export const composePreviewFailure = Match.type<ComposePreviewError>().pipe(
  Match.tagsExhaustive({
    ComposeNotFound: composeMissing,
    SenderMailboxMissing: senderMissing,
    RecipientsMissing: () =>
      Effect.fail(new InvalidRecipients({ invalid: [] })),
    SenderAliasMissing: ({ email }) =>
      Effect.fail(new InvalidSender({ email })),
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);

export const replyPreviewFailure = Match.type<ReplyPreviewError>().pipe(
  Match.tagsExhaustive({
    ReplyThreadNotFound: () => Effect.fail(new HttpApiError.NotFound()),
    ReplyRecipientsInvalid: ({ invalid }) =>
      Effect.fail(new InvalidRecipients({ invalid })),
    GapsUnfilled: () => Effect.fail(new HttpApiError.BadRequest()),
    DraftConflict: () => Effect.fail(new HttpApiError.Conflict()),
    AuthRevoked: gmailRevoked,
    RateLimited: gmailRateLimited,
    Transient: gmailUnreachable,
    ProviderUnavailable: gmailUnreachable,
  })
);
