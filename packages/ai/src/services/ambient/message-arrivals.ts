import { MessageArrivals } from "@avazal/chat/ports/message-arrivals";
import { Effect, Layer } from "effect";
import { AiQueue, enqueueAiJobs } from "../queue/ai-queue";

export const MessageArrivalsLive = Layer.effect(
  MessageArrivals,
  Effect.map(AiQueue, (queue) =>
    MessageArrivals.of({
      arrived: (arrivals) =>
        enqueueAiJobs(
          arrivals.map((arrival) => ({ _tag: "ClassifyChat", ...arrival }))
        ).pipe(
          Effect.provideService(AiQueue, queue),
          Effect.catchAll((error) =>
            Effect.logWarning("chat arrivals not queued for labels").pipe(
              Effect.annotateLogs({ reason: error.reason })
            )
          ),
          Effect.withSpan("MessageArrivals.arrived")
        ),
    })
  )
);
