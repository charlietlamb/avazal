import type { UndoError } from "@avazal/ai/send-undo";
import type { Outbox } from "@avazal/mail/outbox";
import type { InvalidSendTime as SendTimeRejected } from "@avazal/mail/outbox-domain";
import { InvalidSendTime } from "@avazal/schema/outbox";
import { AlreadySent } from "@avazal/schema/outbox-api";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";

type RescheduleError = Effect.Effect.Error<
  ReturnType<(typeof Outbox.Service)["reschedule"]>
>;

const sendMissing = () => Effect.fail(new HttpApiError.NotFound());

const alreadySent = ({ status }: { readonly status: AlreadySent["status"] }) =>
  Effect.fail(new AlreadySent({ status }));

export const invalidSendTime = ({ reason }: SendTimeRejected) =>
  Effect.fail(new InvalidSendTime({ reason }));

export const undoFailure = Match.type<UndoError>().pipe(
  Match.tagsExhaustive({
    OutboxNotFound: sendMissing,
    ComposeNotFound: sendMissing,
    DraftNotFound: sendMissing,
    AlreadySent: alreadySent,
  })
);

export const sendNowFailure = Match.type<
  Effect.Effect.Error<ReturnType<(typeof Outbox.Service)["sendNow"]>>
>().pipe(
  Match.tagsExhaustive({
    OutboxNotFound: sendMissing,
    AlreadySent: alreadySent,
  })
);

export const rescheduleFailure = Match.type<RescheduleError>().pipe(
  Match.tagsExhaustive({
    OutboxNotFound: sendMissing,
    AlreadySent: alreadySent,
    InvalidSendTime: invalidSendTime,
  })
);
