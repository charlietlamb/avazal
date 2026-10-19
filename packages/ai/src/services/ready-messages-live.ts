import { ReadyMessages } from "@avazal/mail/ready-messages";
import { Clock, Duration, Effect, Layer } from "effect";
import { AiStore } from "../repositories/ai-store";
import { AiQueue, enqueueAiJobs } from "./ai-queue";

const SWEEP_WINDOW = Duration.days(14);
const SWEEP_GRACE = Duration.minutes(2);
const SWEEP_LIMIT = 500;

export const ReadyMessagesLive = Layer.effect(
  ReadyMessages,
  Effect.gen(function* () {
    const store = yield* AiStore;
    const queue = Layer.succeed(AiQueue, yield* AiQueue);

    return ReadyMessages.of({
      notify: (accountId, messageIds) =>
        enqueueAiJobs(
          messageIds.map((messageId) => ({
            _tag: "Classify" as const,
            accountId,
            messageId,
          }))
        ).pipe(
          Effect.provide(queue),
          Effect.withSpan("ReadyMessages.notify"),
          Effect.annotateLogs({ accountId })
        ),
      sweep: () =>
        Effect.gen(function* () {
          const now = yield* Clock.currentTimeMillis;
          const ready = yield* store.unclassifiedReady({
            since: new Date(now - Duration.toMillis(SWEEP_WINDOW)),
            syncedBefore: new Date(now - Duration.toMillis(SWEEP_GRACE)),
            limit: SWEEP_LIMIT,
          });
          yield* enqueueAiJobs(
            ready.map((message) => ({ _tag: "Classify" as const, ...message }))
          );
          return ready.length;
        }).pipe(Effect.provide(queue), Effect.withSpan("ReadyMessages.sweep")),
    });
  })
);
