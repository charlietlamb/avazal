import { DraftSend } from "@avazal/ambient/services/assistant/draft-send";
import { TrackingNotFound } from "@avazal/schema/assistant/tracking";
import { CurrentMember } from "@avazal/schema/principal";
import type { TrackingSendInput } from "@avazal/schema/public/assistant";
import { Effect } from "effect";

export const trackingSend = (input: TrackingSendInput) =>
  Effect.gen(function* () {
    const member = yield* CurrentMember;
    const sender = yield* DraftSend;
    return yield* sender.send(member, input);
  }).pipe(
    Effect.catchTags({
      Rejected: (error) =>
        Effect.fail(
          new TrackingNotFound({ message: `Couldn't send: ${error.reason}` })
        ),
      WriteNotFound: () =>
        Effect.fail(
          new TrackingNotFound({ message: "That conversation is gone." })
        ),
    }),
    Effect.withSpan("PublicAssistant.tracking_send")
  );
