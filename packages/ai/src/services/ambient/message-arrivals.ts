import { MessageArrivals } from "@avazal/chat/ports/message-arrivals";
import { retryEnqueue } from "@avazal/jobs/retry-enqueue";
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
          : retryEnqueue("chat arrivals for labels", () =>
              enqueueAiJobs(
                arrivals.map((arrival) => ({
                  _tag: "ClassifyChat",
                  ...arrival,
                }))
              ).pipe(Effect.provideService(AiQueue, queue))
            )
        ).pipe(Effect.withSpan("MessageArrivals.arrived")),
    });
  })
);
