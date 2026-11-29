import { MessageArrivals } from "@avazal/chat/ports/message-arrivals";
import { Config, Effect, Layer } from "effect";
import { AiQueue, enqueueAiJobs } from "../queue/ai-queue";

const AmbientAiDisabled = Config.boolean("AMBIENT_AI_DISABLED").pipe(
  Config.withDefault(false)
);

export const MessageArrivalsLive = Layer.effect(
  MessageArrivals,
  Effect.gen(function* () {
    const queue = yield* AiQueue;
    const disabled = yield* AmbientAiDisabled;
    return MessageArrivals.of({
      arrived: (arrivals) =>
        (disabled
          ? Effect.logDebug("ambient ai disabled, chat arrivals not queued")
          : enqueueAiJobs(
              arrivals.map((arrival) => ({ _tag: "ClassifyChat", ...arrival }))
            ).pipe(
              Effect.provideService(AiQueue, queue),
              Effect.catchAll((error) =>
                Effect.logWarning("chat arrivals not queued for labels").pipe(
                  Effect.annotateLogs({ reason: error.reason })
                )
              )
            )
        ).pipe(Effect.withSpan("MessageArrivals.arrived")),
    });
  })
);
