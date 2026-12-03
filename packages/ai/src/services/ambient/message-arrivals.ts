import { MessageArrivals } from "@avazal/chat/ports/message-arrivals";
import { ReactionArrivals } from "@avazal/chat/ports/reaction-arrivals";
import { retryEnqueue } from "@avazal/jobs/retry-enqueue";
import { Config, Effect, Layer } from "effect";
import type { AiJob } from "../../domain/jobs";
import { AiQueue, enqueueAiJobs } from "../queue/ai-queue";

const AmbientAiDisabled = Config.boolean("AMBIENT_AI_DISABLED").pipe(
  Config.withDefault(false)
);

const queuedWith = Effect.gen(function* () {
  const queue = yield* AiQueue;
  const disabled = yield* AmbientAiDisabled;
  return (what: string, jobs: readonly AiJob[]) =>
    (disabled
      ? Effect.logDebug(`ambient ai disabled, ${what} not queued`)
      : retryEnqueue(what, () =>
          enqueueAiJobs(jobs).pipe(Effect.provideService(AiQueue, queue))
        )
    ).pipe(Effect.withSpan("AiArrivals.queue"));
});

export const MessageArrivalsLive = Layer.effect(
  MessageArrivals,
  Effect.map(queuedWith, (queued) =>
    MessageArrivals.of({
      arrived: (arrivals) =>
        queued(
          "chat arrivals for labels",
          arrivals.map((arrival) => ({ _tag: "ClassifyChat", ...arrival }))
        ),
    })
  )
);

export const ReactionArrivalsLive = Layer.effect(
  ReactionArrivals,
  Effect.map(queuedWith, (queued) =>
    ReactionArrivals.of({
      reacted: (arrivals) =>
        queued(
          "reactions for triggers",
          arrivals.map((arrival) => ({ _tag: "ClassifyReaction", ...arrival }))
        ),
    })
  )
);
