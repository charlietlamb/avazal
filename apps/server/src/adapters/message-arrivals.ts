import { AiQueue, enqueueAiJobs } from "@avazal/ai/services/queue/ai-queue";
import { MessageArrivals } from "@avazal/chat-sync/services/surfaces/message-arrivals";
import { Effect, Layer } from "effect";

export const MessageArrivalsLive = Layer.effect(
  MessageArrivals,
  Effect.map(AiQueue, (queue) =>
    MessageArrivals.of({
      arrived: ({ organizationId, conversationId, message }) =>
        enqueueAiJobs([
          {
            _tag: "ChatClassify",
            organizationId,
            conversationId,
            messageId: message.id,
          },
        ]).pipe(
          Effect.provideService(AiQueue, queue),
          Effect.catchAllCause((cause) =>
            Effect.logWarning("chat classification not queued", cause)
          ),
          Effect.withSpan("MessageArrivals.arrived"),
          Effect.annotateLogs({ conversationId })
        ),
    })
  )
);
