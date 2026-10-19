import type { UndoError } from "@avazal/ai/send-undo";
import { AlreadySent } from "@avazal/schema/outbox-api";
import { HttpApiError } from "@effect/platform";
import { Effect, Match } from "effect";

const sendMissing = () => Effect.fail(new HttpApiError.NotFound());

export const undoFailure = Match.type<UndoError>().pipe(
  Match.tagsExhaustive({
    OutboxNotFound: sendMissing,
    ComposeNotFound: sendMissing,
    DraftNotFound: sendMissing,
    AlreadySent: ({ status }) => Effect.fail(new AlreadySent({ status })),
  })
);
