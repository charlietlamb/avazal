import type { Compose } from "@avazal/ai/compose";
import type {
  ComposePreviewError,
  ReplyPreviewError,
} from "@avazal/ai/draft-verdicts";
import type { ForwardCompose } from "@avazal/ai/forward-compose";
import type { ReplySender } from "@avazal/ai/send-reply";
import type { UndoError } from "@avazal/ai/send-undo";
import type {
  PostmasterPermissionMissing,
  SendingDomainNotFound,
} from "@avazal/deliverability/errors";
import type {
  PostmasterReauth,
  PostmasterUnavailable,
} from "@avazal/deliverability/postmaster-provider";
import type { Outbox } from "@avazal/mail/outbox";
import { NoMailbox } from "@avazal/schema/compose-api";
import { InvalidRecipients } from "@avazal/schema/drafts-api";
import {
  PermissionRequired,
  ReconnectRequired,
  ServerUnreachable,
} from "@avazal/schema/errors";
import { AlreadySent } from "@avazal/schema/outbox-api";
import { InvalidSender } from "@avazal/schema/send-as";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";
import { notFound } from "../../http/api-errors";
import {
  gmailFailures,
  invalidSendTime,
  sendFailures,
} from "./provider-errors";

type ErrorOf<
  F extends (...args: never[]) => Effect.Effect<unknown, unknown, unknown>,
> = Effect.Effect.Error<ReturnType<F>>;

export const senderMissing = () => Effect.fail(new NoMailbox());

const composeDraftFailures = {
  ComposeNotFound: notFound,
  SenderMailboxMissing: senderMissing,
  RecipientsMissing: () => Effect.fail(new InvalidRecipients({ invalid: [] })),
  SenderAliasMissing: ({ email }: { readonly email: string }) =>
    Effect.fail(new InvalidSender({ email })),
};

const replyDraftFailures = {
  ReplyThreadNotFound: notFound,
  ReplyRecipientsInvalid: ({
    invalid,
  }: {
    readonly invalid: InvalidRecipients["invalid"];
  }) => Effect.fail(new InvalidRecipients({ invalid })),
  GapsUnfilled: () => Effect.fail(new HttpApiError.BadRequest()),
  DraftConflict: () => Effect.fail(new HttpApiError.Conflict()),
};

export const composeSendFailure = Match.type<
  ErrorOf<(typeof Compose.Service)["send"]>
>().pipe(
  Match.tagsExhaustive({
    ...composeDraftFailures,
    ...sendFailures,
    ...gmailFailures,
    ComposeSending: () => Effect.fail(new HttpApiError.Conflict()),
  })
);

export const composeSendersFailure = Match.type<
  ErrorOf<(typeof Compose.Service)["senders"]>
>().pipe(
  Match.tagsExhaustive({
    SenderMailboxMissing: senderMissing,
    ...gmailFailures,
  })
);

export const forwardFailure = Match.type<
  ErrorOf<(typeof ForwardCompose.Service)["forward"]>
>().pipe(
  Match.tagsExhaustive({ ForwardSourceMissing: notFound, ...gmailFailures })
);

export const replyFailure = Match.type<
  ErrorOf<(typeof ReplySender.Service)["reply"]>
>().pipe(
  Match.tagsExhaustive({
    ...replyDraftFailures,
    ...sendFailures,
    ...gmailFailures,
  })
);

export const draftPreviewFailure = Match.type<
  ComposePreviewError | ReplyPreviewError
>().pipe(
  Match.tagsExhaustive({
    ...composeDraftFailures,
    ...replyDraftFailures,
    ...gmailFailures,
  })
);

const alreadySent = ({ status }: { readonly status: AlreadySent["status"] }) =>
  Effect.fail(new AlreadySent({ status }));

export const undoFailure = Match.type<UndoError>().pipe(
  Match.tagsExhaustive({
    OutboxNotFound: notFound,
    ComposeNotFound: notFound,
    DraftNotFound: notFound,
    AlreadySent: alreadySent,
  })
);

export const sendNowFailure = Match.type<
  ErrorOf<(typeof Outbox.Service)["sendNow"]>
>().pipe(
  Match.tagsExhaustive({ OutboxNotFound: notFound, AlreadySent: alreadySent })
);

export const rescheduleFailure = Match.type<
  ErrorOf<(typeof Outbox.Service)["reschedule"]>
>().pipe(
  Match.tagsExhaustive({
    OutboxNotFound: notFound,
    AlreadySent: alreadySent,
    InvalidSendTime: invalidSendTime,
  })
);

export const sendingDomainMissing = (_: SendingDomainNotFound) => notFound();

export const postmasterFailure = Match.type<
  | SendingDomainNotFound
  | PostmasterPermissionMissing
  | PostmasterReauth
  | PostmasterUnavailable
>().pipe(
  Match.tagsExhaustive({
    SendingDomainNotFound: notFound,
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
