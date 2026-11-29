import type { Compose } from "@avazal/ai/services/compose/compose";
import type { ForwardCompose } from "@avazal/ai/services/compose/forward-compose";
import type { ReplySender } from "@avazal/ai/services/compose/send-reply";
import type { UndoError } from "@avazal/ai/services/compose/send-undo";
import type { Outbox } from "@avazal/mail/services/outbox/outbox";
import { NoMailbox } from "@avazal/schema/mail/api/compose";
import { InvalidRecipients } from "@avazal/schema/mail/api/drafts";
import { AlreadySent } from "@avazal/schema/mail/api/outbox";
import { InvalidSender } from "@avazal/schema/mail/sending/send-as";
import { Effect, Match } from "effect";
import { type AccessDenied, accessCases } from "../../http/access-cases";
import { badRequest, conflict, notFound } from "../../http/api-errors";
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
  GapsUnfilled: badRequest,
  DraftConflict: conflict,
};

export const composeSendFailure = Match.type<
  ErrorOf<(typeof Compose.Service)["send"]>
>().pipe(
  Match.tagsExhaustive({
    ...composeDraftFailures,
    ...sendFailures,
    ...gmailFailures,
    ComposeSending: conflict,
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
  ErrorOf<(typeof ForwardCompose.Service)["forward"]> | AccessDenied
>().pipe(
  Match.tagsExhaustive({
    ...accessCases,
    ForwardSourceMissing: notFound,
    ...gmailFailures,
  })
);

export const replyFailure = Match.type<
  ErrorOf<(typeof ReplySender.Service)["reply"]> | AccessDenied
>().pipe(
  Match.tagsExhaustive({
    ...accessCases,
    ...replyDraftFailures,
    ...sendFailures,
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
