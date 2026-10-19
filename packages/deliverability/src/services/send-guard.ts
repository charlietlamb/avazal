import { SendRefused, SendUnconfirmed } from "@avazal/mail/errors";
import { SendGuard } from "@avazal/mail/send-guard";
import { Effect, Layer } from "effect";
import { draftOfEmail, SendVerdicts } from "./send-verdicts";

export const SendGuardLive = Layer.effect(
  SendGuard,
  Effect.gen(function* () {
    const verdicts = yield* SendVerdicts;
    return SendGuard.of({
      review: (actor, send) =>
        Effect.gen(function* () {
          const result = yield* verdicts.review(
            actor,
            send.accountId,
            draftOfEmail(send.email),
            send.timeZone
          );
          const hard = result.blocks.find((block) => !block.overridable);
          if (hard !== undefined) {
            return yield* new SendRefused({ block: hard });
          }
          const unconfirmed = result.blocks.filter(
            (block) => !send.acknowledged.includes(block.id)
          );
          if (unconfirmed.length > 0) {
            return yield* new SendUnconfirmed({ blocks: unconfirmed });
          }
          return { sendAt: result.slot?.sendAt };
        }).pipe(
          Effect.withSpan("SendGuard.review"),
          Effect.annotateLogs({ accountId: send.accountId })
        ),
    });
  })
);
